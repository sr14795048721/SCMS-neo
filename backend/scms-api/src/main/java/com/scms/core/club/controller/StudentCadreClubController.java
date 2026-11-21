package com.scms.core.club.controller;

import com.scms.core.club.dto.ClubMemberLabelUpdateRequest;
import com.scms.core.club.dto.ManagerClubJoinRequestResponse;
import com.scms.core.club.dto.ManagerClubMemberResponse;
import com.scms.core.club.dto.StudentCadreClubWorkspaceResponse;
import com.scms.core.club.service.StudentCadreClubService;
import com.scms.core.common.api.ApiResponse;
import com.scms.core.common.web.ApiResponseFactory;
import com.scms.core.score.dto.ClubScoreBatchApplyRequest;
import com.scms.core.score.dto.ClubScoreBatchApplyResponse;
import com.scms.core.score.dto.ClubScoreBatchOcrResponse;
import com.scms.core.score.dto.ClubScoreRankingResponse;
import com.scms.core.score.dto.ClubScoreRecordMutationRequest;
import com.scms.core.score.dto.ClubScoreRecordResponse;
import com.scms.core.score.dto.ClubScoreRuleMutationRequest;
import com.scms.core.score.dto.ScoreRuleResponse;
import jakarta.validation.Valid;
import org.springframework.http.MediaType;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

@RestController
@RequestMapping("/api/v1/students/me/clubs")
@PreAuthorize("hasRole('STUDENT')")
public class StudentCadreClubController {

    private final StudentCadreClubService studentCadreClubService;
    private final ApiResponseFactory responseFactory;

    public StudentCadreClubController(StudentCadreClubService studentCadreClubService,
                                      ApiResponseFactory responseFactory) {
        this.studentCadreClubService = studentCadreClubService;
        this.responseFactory = responseFactory;
    }

    @GetMapping("/{clubId}/cadre")
    public ApiResponse<StudentCadreClubWorkspaceResponse> detail(@PathVariable("clubId") Long clubId) {
        return responseFactory.success(studentCadreClubService.getWorkspace(clubId));
    }

    @GetMapping("/{clubId}/cadre/members")
    public ApiResponse<List<ManagerClubMemberResponse>> members(@PathVariable("clubId") Long clubId) {
        return responseFactory.success(studentCadreClubService.listMembers(clubId));
    }

    @PatchMapping("/{clubId}/cadre/members/{studentUserId}/label")
    public ApiResponse<Void> updateMemberLabel(@PathVariable("clubId") Long clubId,
                                               @PathVariable("studentUserId") Long studentUserId,
                                               @Valid @RequestBody ClubMemberLabelUpdateRequest request) {
        studentCadreClubService.updateMemberLabel(clubId, studentUserId, request);
        return responseFactory.success(null);
    }

    @GetMapping("/{clubId}/cadre/join-requests")
    public ApiResponse<List<ManagerClubJoinRequestResponse>> joinRequests(@PathVariable("clubId") Long clubId) {
        return responseFactory.success(studentCadreClubService.listJoinRequests(clubId));
    }

    @PostMapping("/{clubId}/cadre/join-requests/{requestId}/approve")
    public ApiResponse<ManagerClubJoinRequestResponse> approveJoinRequest(@PathVariable("clubId") Long clubId,
                                                                         @PathVariable("requestId") Long requestId) {
        return responseFactory.success(studentCadreClubService.approveJoinRequest(clubId, requestId));
    }

    @PostMapping("/{clubId}/cadre/join-requests/{requestId}/reject")
    public ApiResponse<ManagerClubJoinRequestResponse> rejectJoinRequest(@PathVariable("clubId") Long clubId,
                                                                         @PathVariable("requestId") Long requestId) {
        return responseFactory.success(studentCadreClubService.rejectJoinRequest(clubId, requestId));
    }

    @GetMapping("/{clubId}/cadre/score-rules/managed")
    public ApiResponse<List<ScoreRuleResponse>> managedScoreRules(@PathVariable("clubId") Long clubId) {
        return responseFactory.success(studentCadreClubService.listManagedRules(clubId));
    }

    @GetMapping("/{clubId}/cadre/score-rules/selectable")
    public ApiResponse<List<ScoreRuleResponse>> selectableScoreRules(@PathVariable("clubId") Long clubId) {
        return responseFactory.success(studentCadreClubService.listSelectableRules(clubId));
    }

    @PostMapping("/{clubId}/cadre/score-rules")
    public ApiResponse<ScoreRuleResponse> createScoreRule(@PathVariable("clubId") Long clubId,
                                                          @Valid @RequestBody ClubScoreRuleMutationRequest request) {
        return responseFactory.success(studentCadreClubService.createRule(clubId, request));
    }

    @PatchMapping("/{clubId}/cadre/score-rules/{ruleId}")
    public ApiResponse<ScoreRuleResponse> updateScoreRule(@PathVariable("clubId") Long clubId,
                                                          @PathVariable("ruleId") Long ruleId,
                                                          @Valid @RequestBody ClubScoreRuleMutationRequest request) {
        return responseFactory.success(studentCadreClubService.updateRule(clubId, ruleId, request));
    }

    @DeleteMapping("/{clubId}/cadre/score-rules/{ruleId}")
    public ApiResponse<Void> deleteScoreRule(@PathVariable("clubId") Long clubId,
                                             @PathVariable("ruleId") Long ruleId) {
        studentCadreClubService.deleteRule(clubId, ruleId);
        return responseFactory.success(null);
    }

    @GetMapping("/{clubId}/cadre/score-records")
    public ApiResponse<List<ClubScoreRecordResponse>> scoreRecords(@PathVariable("clubId") Long clubId) {
        return responseFactory.success(studentCadreClubService.listScoreRecords(clubId));
    }

    @PostMapping("/{clubId}/cadre/score-records")
    public ApiResponse<ClubScoreRecordResponse> addScoreRecord(@PathVariable("clubId") Long clubId,
                                                               @Valid @RequestBody ClubScoreRecordMutationRequest request) {
        return responseFactory.success(studentCadreClubService.addScoreRecord(clubId, request));
    }

    @DeleteMapping("/{clubId}/cadre/score-records/{recordId}")
    public ApiResponse<Void> deleteScoreRecord(@PathVariable("clubId") Long clubId,
                                               @PathVariable("recordId") Long recordId) {
        studentCadreClubService.deleteScoreRecord(clubId, recordId);
        return responseFactory.success(null);
    }

    @GetMapping("/{clubId}/cadre/score-rankings")
    public ApiResponse<List<ClubScoreRankingResponse>> scoreRankings(@PathVariable("clubId") Long clubId,
                                                                     @RequestParam(name = "range", defaultValue = "all") String range) {
        return responseFactory.success(studentCadreClubService.listScoreRankings(clubId, range));
    }

    @PostMapping(path = "/{clubId}/cadre/score-batch/ocr", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ApiResponse<ClubScoreBatchOcrResponse> recognizeScoreBatch(@PathVariable("clubId") Long clubId,
                                                                      @RequestPart("file") MultipartFile file) {
        return responseFactory.success(studentCadreClubService.recognizeScoreBatch(clubId, file));
    }

    @PostMapping("/{clubId}/cadre/score-batch/apply")
    public ApiResponse<ClubScoreBatchApplyResponse> applyScoreBatch(@PathVariable("clubId") Long clubId,
                                                                     @Valid @RequestBody ClubScoreBatchApplyRequest request) {
        return responseFactory.success(studentCadreClubService.applyScoreBatch(clubId, request));
    }

}
