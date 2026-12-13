package com.scms.core.score.service;

import com.scms.core.club.domain.ClubDutyPermission;
import com.scms.core.club.domain.ClubStudentMemberEntity;
import com.scms.core.club.repository.ClubRepository;
import com.scms.core.club.repository.ClubStudentMemberRepository;
import com.scms.core.club.service.ClubDutyAccessService;
import com.scms.core.common.error.ErrorCode;
import com.scms.core.common.exception.BusinessException;
import com.scms.core.score.dto.ClubScoreBatchApplyFailure;
import com.scms.core.score.dto.ClubScoreBatchApplyRequest;
import com.scms.core.score.dto.ClubScoreBatchApplyResponse;
import com.scms.core.score.dto.ClubScoreBatchCandidate;
import com.scms.core.score.dto.ClubScoreBatchLineResponse;
import com.scms.core.score.dto.ClubScoreBatchOcrResponse;
import com.scms.core.score.dto.ClubScoreRecordMutationRequest;
import com.scms.core.student.domain.StudentInfoEntity;
import com.scms.core.student.repository.StudentInfoRepository;
import com.scms.core.user.domain.UserEntity;
import com.scms.core.user.domain.UserRole;
import com.scms.core.user.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

@Service
public class ClubScoreBatchService {

    private static final Logger log = LoggerFactory.getLogger(ClubScoreBatchService.class);
    private static final long MAX_IMAGE_BYTES = 10L * 1024 * 1024;
    private static final int MAX_BATCH_MEMBERS = 200;

    private static final String STATUS_MATCHED = "MATCHED";
    private static final String STATUS_AMBIGUOUS = "AMBIGUOUS";
    private static final String STATUS_UNMATCHED = "UNMATCHED";
    private static final String STATUS_DUPLICATE = "DUPLICATE";

    private final ClubDutyAccessService clubDutyAccessService;
    private final ClubRepository clubRepository;
    private final ClubStudentMemberRepository clubStudentMemberRepository;
    private final UserRepository userRepository;
    private final StudentInfoRepository studentInfoRepository;
    private final ScoreService scoreService;
    private final ScoreOcrClient scoreOcrClient;

    public ClubScoreBatchService(ClubDutyAccessService clubDutyAccessService,
                                 ClubRepository clubRepository,
                                 ClubStudentMemberRepository clubStudentMemberRepository,
                                 UserRepository userRepository,
                                 StudentInfoRepository studentInfoRepository,
                                 ScoreService scoreService,
                                 ScoreOcrClient scoreOcrClient) {
        this.clubDutyAccessService = clubDutyAccessService;
        this.clubRepository = clubRepository;
        this.clubStudentMemberRepository = clubStudentMemberRepository;
        this.userRepository = userRepository;
        this.studentInfoRepository = studentInfoRepository;
        this.scoreService = scoreService;
        this.scoreOcrClient = scoreOcrClient;
    }

    public ClubScoreBatchOcrResponse recognize(Long clubId, MultipartFile file) {
        clubDutyAccessService.requirePermission(clubId, ClubDutyPermission.SCORE_MANAGEMENT);
        requireImage(file);
        requireClub(clubId);

        byte[] bytes;
        try {
            bytes = file.getBytes();
        } catch (IOException exception) {
            throw new BusinessException(ErrorCode.SYSTEM_ERROR, "failed to read image");
        }

        List<String> lines = scoreOcrClient.recognize(bytes, file.getContentType());
        List<RosterMember> roster = loadRoster(clubId);

        return matchLines(lines, roster);
    }

    public ClubScoreBatchApplyResponse apply(Long clubId, ClubScoreBatchApplyRequest request) {
        clubDutyAccessService.requirePermission(clubId, ClubDutyPermission.SCORE_MANAGEMENT);
        requireClub(clubId);

        List<Long> userIds = request.userIds() == null
                ? List.of()
                : request.userIds().stream()
                        .filter(Objects::nonNull)
                        .filter(id -> id > 0)
                        .collect(Collectors.toCollection(LinkedHashSet::new))
                        .stream()
                        .toList();
        if (userIds.isEmpty()) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "no selected members");
        }
        if (userIds.size() > MAX_BATCH_MEMBERS) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "too many members in one batch");
        }
        if (request.ruleId() == null && (request.scoreDelta() == null || request.scoreDelta() == 0)) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "score delta must not be zero");
        }

        Map<Long, String> names = loadRoster(clubId).stream()
                .collect(Collectors.toMap(RosterMember::userId, RosterMember::displayName, (left, right) -> left));

        int successCount = 0;
        List<ClubScoreBatchApplyFailure> failures = new ArrayList<>();
        for (Long userId : userIds) {
            try {
                scoreService.addClubScore(clubId, new ClubScoreRecordMutationRequest(
                        userId,
                        request.ruleId(),
                        request.scoreDelta(),
                        request.reason()
                ));
                successCount++;
            } catch (BusinessException exception) {
                failures.add(new ClubScoreBatchApplyFailure(
                        userId,
                        names.getOrDefault(userId, ""),
                        exception.getMessage()
                ));
            } catch (RuntimeException exception) {
                log.error("SCMS score batch apply failed clubId={} userId={}", clubId, userId, exception);
                failures.add(new ClubScoreBatchApplyFailure(userId, names.getOrDefault(userId, ""), "score apply failed"));
            }
        }

        return new ClubScoreBatchApplyResponse(successCount, failures.size(), failures);
    }

    private ClubScoreBatchOcrResponse matchLines(List<String> lines, List<RosterMember> roster) {
        List<ClubScoreBatchLineResponse> results = new ArrayList<>();
        Set<Long> matchedUserIds = new HashSet<>();
        int matchedCount = 0;
        int ambiguousCount = 0;
        int unmatchedCount = 0;
        int duplicateCount = 0;

        for (String line : lines) {
            String rawText = line == null ? "" : line.trim();
            if (rawText.isEmpty()) {
                continue;
            }

            String normalizedLine = normalizeForMatch(rawText);
            if (normalizedLine.isEmpty()) {
                continue;
            }

            List<RosterMember> candidates = findByDisplayName(normalizedLine, roster);
            if (candidates.isEmpty()) {
                candidates = findByStudentNo(normalizedLine, roster);
            } else if (candidates.size() > 1) {
                List<RosterMember> exactMatches = candidates.stream()
                        .filter(member -> normalizeForMatch(member.displayName()).equals(normalizedLine))
                        .toList();
                if (exactMatches.size() == 1) {
                    candidates = exactMatches;
                }
            }

            String status;
            if (candidates.isEmpty()) {
                status = STATUS_UNMATCHED;
                unmatchedCount++;
            } else if (candidates.size() > 1) {
                status = STATUS_AMBIGUOUS;
                ambiguousCount++;
            } else if (!matchedUserIds.add(candidates.get(0).userId())) {
                status = STATUS_DUPLICATE;
                duplicateCount++;
            } else {
                status = STATUS_MATCHED;
                matchedCount++;
            }

            results.add(new ClubScoreBatchLineResponse(
                    rawText,
                    status,
                    candidates.stream().map(this::toCandidate).toList()
            ));
        }

        return new ClubScoreBatchOcrResponse(
                results,
                matchedCount,
                ambiguousCount,
                unmatchedCount,
                duplicateCount,
                roster.stream().map(this::toCandidate).toList()
        );
    }

    private List<RosterMember> findByDisplayName(String normalizedLine, List<RosterMember> roster) {
        return roster.stream()
                .filter(member -> {
                    String normalizedName = normalizeForMatch(member.displayName());
                    return !normalizedName.isEmpty() && normalizedLine.contains(normalizedName);
                })
                .toList();
    }

    private List<RosterMember> findByStudentNo(String normalizedLine, List<RosterMember> roster) {
        return roster.stream()
                .filter(member -> {
                    String normalizedNo = normalizeForMatch(member.studentNo());
                    return !normalizedNo.isEmpty() && normalizedLine.contains(normalizedNo);
                })
                .toList();
    }

    private ClubScoreBatchCandidate toCandidate(RosterMember member) {
        return new ClubScoreBatchCandidate(
                member.userId(),
                member.displayName(),
                member.studentNo(),
                member.grade(),
                member.className()
        );
    }

    private List<RosterMember> loadRoster(Long clubId) {
        List<ClubStudentMemberEntity> members = clubStudentMemberRepository.findAllByClubId(clubId);
        List<Long> studentIds = members.stream()
                .map(ClubStudentMemberEntity::getStudentUserId)
                .distinct()
                .toList();
        Map<Long, UserEntity> userMap = userRepository.findAllByIdInAndRole(studentIds, UserRole.STUDENT)
                .stream()
                .collect(Collectors.toMap(UserEntity::getId, item -> item));
        Map<Long, StudentInfoEntity> infoMap = studentInfoRepository.findAllByUserIdIn(studentIds)
                .stream()
                .collect(Collectors.toMap(StudentInfoEntity::getUserId, item -> item));

        return studentIds.stream()
                .map(userId -> {
                    UserEntity user = userMap.get(userId);
                    StudentInfoEntity info = infoMap.get(userId);
                    String displayName = info == null || info.getDisplayName() == null
                            ? ""
                            : info.getDisplayName().trim();
                    if (displayName.isEmpty()) {
                        displayName = user == null ? "" : defaultString(user.getUsername());
                    }
                    return new RosterMember(
                            userId,
                            displayName,
                            info == null ? "" : defaultString(info.getStudentNo()),
                            info == null ? "" : defaultString(info.getGrade()),
                            info == null ? "" : defaultString(info.getClassName())
                    );
                })
                .toList();
    }

    private void requireImage(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "image file is required");
        }
        if (file.getSize() > MAX_IMAGE_BYTES) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "image file is too large");
        }
        String contentType = file.getContentType();
        if (contentType != null && !contentType.isBlank() && !contentType.toLowerCase(Locale.ROOT).startsWith("image/")) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "image file is required");
        }
    }

    private void requireClub(Long clubId) {
        if (clubId == null || clubId <= 0 || clubRepository.findById(clubId).isEmpty()) {
            throw new BusinessException(ErrorCode.NOT_FOUND, "club not found");
        }
    }

    private static String normalizeForMatch(String value) {
        if (value == null) {
            return "";
        }
        String halfWidth = toHalfWidth(value);
        return halfWidth
                .replaceAll("[\\s\\p{Punct}，。、；：？！（）【】《》〈〉「」『』·—…“”‘’]+", "")
                .toLowerCase(Locale.ROOT);
    }

    private static String toHalfWidth(String value) {
        StringBuilder builder = new StringBuilder(value.length());
        for (char current : value.toCharArray()) {
            if (current >= '０' && current <= '９') {
                builder.append((char) ('0' + (current - '０')));
            } else if (current >= 'Ａ' && current <= 'Ｚ') {
                builder.append((char) ('A' + (current - 'Ａ')));
            } else if (current >= 'ａ' && current <= 'ｚ') {
                builder.append((char) ('a' + (current - 'ａ')));
            } else if (current == '\u3000') {
                builder.append(' ');
            } else {
                builder.append(current);
            }
        }
        return builder.toString();
    }

    private String defaultString(String value) {
        return value == null ? "" : value;
    }

    private record RosterMember(
            Long userId,
            String displayName,
            String studentNo,
            String grade,
            String className
    ) {
    }
}
