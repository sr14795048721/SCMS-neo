package com.scms.core.score;

import com.scms.core.club.domain.ClubDutyPermission;
import com.scms.core.club.domain.ClubEntity;
import com.scms.core.club.domain.ClubStudentMemberEntity;
import com.scms.core.club.repository.ClubRepository;
import com.scms.core.club.repository.ClubStudentMemberRepository;
import com.scms.core.club.service.ClubDutyAccessService;
import com.scms.core.common.error.ErrorCode;
import com.scms.core.common.exception.BusinessException;
import com.scms.core.score.dto.ClubScoreBatchApplyRequest;
import com.scms.core.score.dto.ClubScoreBatchApplyResponse;
import com.scms.core.score.dto.ClubScoreBatchOcrResponse;
import com.scms.core.score.dto.ClubScoreRecordMutationRequest;
import com.scms.core.score.service.ClubScoreBatchService;
import com.scms.core.score.service.ScoreOcrClient;
import com.scms.core.score.service.ScoreService;
import com.scms.core.student.domain.StudentInfoEntity;
import com.scms.core.student.repository.StudentInfoRepository;
import com.scms.core.user.domain.UserEntity;
import com.scms.core.user.domain.UserRole;
import com.scms.core.user.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class ClubScoreBatchServiceTest {

    private ClubDutyAccessService clubDutyAccessService;
    private ClubRepository clubRepository;
    private ClubStudentMemberRepository clubStudentMemberRepository;
    private UserRepository userRepository;
    private StudentInfoRepository studentInfoRepository;
    private ScoreService scoreService;
    private ScoreOcrClient scoreOcrClient;
    private ClubScoreBatchService service;

    @BeforeEach
    void setUp() {
        clubDutyAccessService = mock(ClubDutyAccessService.class);
        clubRepository = mock(ClubRepository.class);
        clubStudentMemberRepository = mock(ClubStudentMemberRepository.class);
        userRepository = mock(UserRepository.class);
        studentInfoRepository = mock(StudentInfoRepository.class);
        scoreService = mock(ScoreService.class);
        scoreOcrClient = mock(ScoreOcrClient.class);
        service = new ClubScoreBatchService(
                clubDutyAccessService,
                clubRepository,
                clubStudentMemberRepository,
                userRepository,
                studentInfoRepository,
                scoreService,
                scoreOcrClient
        );
    }

    @Test
    void recognizeShouldMatchNamesAndFlagAmbiguousUnmatchedDuplicateLines() {
        prepareClub();
        prepareRoster(List.of(
                member(11L, "张三", "2023001"),
                member(12L, "张三", "2023002"),
                member(13L, "李四", "2023003"),
                member(14L, "王五", "2023004")
        ));
        when(scoreOcrClient.recognize(any(), eq("image/png")))
                .thenReturn(List.of("李四", "张三", "2023004", "陌生名字", "李四"));

        ClubScoreBatchOcrResponse response = service.recognize(1L, image());

        assertEquals(5, response.lines().size());
        assertEquals(2, response.matchedCount());
        assertEquals(1, response.ambiguousCount());
        assertEquals(1, response.unmatchedCount());
        assertEquals(1, response.duplicateCount());

        assertEquals("MATCHED", response.lines().get(0).status());
        assertEquals("AMBIGUOUS", response.lines().get(1).status());
        assertEquals(2, response.lines().get(1).candidates().size());
        assertEquals("MATCHED", response.lines().get(2).status());
        assertEquals(14L, response.lines().get(2).candidates().get(0).userId());
        assertEquals("UNMATCHED", response.lines().get(3).status());
        assertEquals("DUPLICATE", response.lines().get(4).status());
    }

    @Test
    void applyShouldDeduplicateAndReportPerMemberFailures() {
        prepareClub();
        when(clubStudentMemberRepository.findAllByClubId(1L)).thenReturn(List.of(
                membership(11L, 1L),
                membership(12L, 1L)
        ));
        when(userRepository.findAllByIdInAndRole(any(), eq(UserRole.STUDENT)))
                .thenReturn(List.of(user(11L, "zhangsan"), user(12L, "lisi")));
        when(studentInfoRepository.findAllByUserIdIn(any()))
                .thenReturn(List.of(info(11L, "张三")));
        when(scoreService.addClubScore(eq(1L), any()))
                .thenAnswer(invocation -> {
                    ClubScoreRecordMutationRequest request = invocation.getArgument(1);
                    if (request.userId() == 11L) {
                        throw new BusinessException(ErrorCode.VALIDATION_ERROR, "target user is not a club member");
                    }
                    return null;
                });

        ClubScoreBatchApplyResponse response = service.apply(1L, new ClubScoreBatchApplyRequest(
                List.of(12L, 12L, 11L), 5L, null, "活动加分"
        ));

        assertEquals(1, response.successCount());
        assertEquals(1, response.failureCount());
        assertEquals(11L, response.failures().get(0).userId());
        assertEquals("张三", response.failures().get(0).displayName());
    }

    @Test
    void applyShouldRejectEmptySelection() {
        prepareClub();

        BusinessException exception = assertThrows(BusinessException.class,
                () -> service.apply(1L, new ClubScoreBatchApplyRequest(List.of(), 5L, null, "活动加分")));

        assertEquals(ErrorCode.VALIDATION_ERROR, exception.getErrorCode());
    }

    @Test
    void recognizeShouldRejectNonImageFile() {
        MockMultipartFile file = new MockMultipartFile("file", "names.txt", "text/plain",
                "张三".getBytes(StandardCharsets.UTF_8));

        BusinessException exception = assertThrows(BusinessException.class, () -> service.recognize(1L, file));

        assertEquals(ErrorCode.VALIDATION_ERROR, exception.getErrorCode());
    }

    private MockMultipartFile image() {
        return new MockMultipartFile("file", "names.png", "image/png",
                new byte[]{(byte) 0x89, 'P', 'N', 'G'});
    }

    private void prepareClub() {
        ClubEntity club = new ClubEntity();
        setId(club, 1L);
        when(clubRepository.findById(1L)).thenReturn(Optional.of(club));
    }

    private void prepareRoster(List<RosterFixture> fixtures) {
        when(clubStudentMemberRepository.findAllByClubId(1L)).thenReturn(
                fixtures.stream().map(item -> membership(item.userId(), 1L)).toList()
        );
        when(userRepository.findAllByIdInAndRole(any(), eq(UserRole.STUDENT))).thenReturn(
                fixtures.stream().map(item -> user(item.userId(), "user" + item.userId())).toList()
        );
        when(studentInfoRepository.findAllByUserIdIn(any())).thenReturn(
                fixtures.stream().map(item -> info(item.userId(), item.displayName(), item.studentNo())).toList()
        );
    }

    private ClubStudentMemberEntity membership(Long userId, Long clubId) {
        ClubStudentMemberEntity entity = new ClubStudentMemberEntity();
        entity.setStudentUserId(userId);
        entity.setClubId(clubId);
        return entity;
    }

    private UserEntity user(Long id, String username) {
        UserEntity entity = new UserEntity();
        setId(entity, id);
        entity.setUsername(username);
        entity.setRole(UserRole.STUDENT);
        return entity;
    }

    private StudentInfoEntity info(Long userId, String displayName) {
        return info(userId, displayName, "2023" + userId);
    }

    private StudentInfoEntity info(Long userId, String displayName, String studentNo) {
        StudentInfoEntity entity = new StudentInfoEntity();
        entity.setUserId(userId);
        entity.setDisplayName(displayName);
        entity.setStudentNo(studentNo);
        entity.setGrade("2023");
        entity.setClassName("1班");
        return entity;
    }

    private RosterFixture member(Long userId, String displayName, String studentNo) {
        return new RosterFixture(userId, displayName, studentNo);
    }

    private void setId(ClubEntity entity, Long id) {
        setField(entity, "id", id);
    }

    private void setId(UserEntity entity, Long id) {
        setField(entity, "id", id);
    }

    private void setField(Object entity, String name, Object value) {
        try {
            var field = entity.getClass().getDeclaredField(name);
            field.setAccessible(true);
            field.set(entity, value);
        } catch (ReflectiveOperationException exception) {
            throw new IllegalStateException(exception);
        }
    }

    private record RosterFixture(Long userId, String displayName, String studentNo) {
    }
}
