package com.scms.core.score.controller;

import com.scms.core.common.api.ApiResponse;
import com.scms.core.common.web.ApiResponseFactory;
import com.scms.core.score.dto.ClubScoreRankingResponse;
import com.scms.core.score.dto.ClubScoreRecordMutationRequest;
import com.scms.core.score.dto.ClubScoreRecordResponse;
import com.scms.core.score.dto.ClubScoreRuleMutationRequest;
import com.scms.core.score.dto.ScoreRuleResponse;
import com.scms.core.score.service.ScoreService;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/managers/me/clubs/{clubId}")
@PreAuthorize("hasRole('CLUB_MANAGER')")
public class ManagerScoreController {

    private final ScoreService scoreService;
    private final ApiResponseFactory responseFactory;

    public ManagerScoreController(ScoreService scoreService, ApiResponseFactory responseFactory) {
        this.scoreService = scoreService;
        this.responseFactory = responseFactory;
    }

    @GetMapping("/score-rules")
    public ApiResponse<List<ScoreRuleResponse>> listRules(@PathVariable("clubId") Long clubId) {
        return responseFactory.success(scoreService.listClubRules(clubId));
    }

    @GetMapping("/score-rules/managed")
    public ApiResponse<List<ScoreRuleResponse>> listManagedRules(@PathVariable("clubId") Long clubId) {
        return responseFactory.success(scoreService.listClubManagedRules(clubId));
    }

    @PostMapping("/score-rules")
    public ApiResponse<ScoreRuleResponse> createRule(@PathVariable("clubId") Long clubId,
                                                     @Valid @RequestBody ClubScoreRuleMutationRequest request) {
        return responseFactory.success(scoreService.createClubRule(clubId, request));
    }

    @PatchMapping("/score-rules/{ruleId}")
    public ApiResponse<ScoreRuleResponse> updateRule(@PathVariable("clubId") Long clubId,
                                                     @PathVariable("ruleId") Long ruleId,
                                                     @Valid @RequestBody ClubScoreRuleMutationRequest request) {
        return responseFactory.success(scoreService.updateClubRule(clubId, ruleId, request));
    }

    @DeleteMapping("/score-rules/{ruleId}")
    public ApiResponse<Void> deleteRule(@PathVariable("clubId") Long clubId,
                                        @PathVariable("ruleId") Long ruleId) {
        scoreService.deleteClubRule(clubId, ruleId);
        return responseFactory.success(null);
    }

    @GetMapping("/score-records")
    public ApiResponse<List<ClubScoreRecordResponse>> listRecords(@PathVariable("clubId") Long clubId) {
        return responseFactory.success(scoreService.listClubScores(clubId));
    }

    @PostMapping("/score-records")
    public ApiResponse<ClubScoreRecordResponse> createRecord(@PathVariable("clubId") Long clubId,
                                                             @Valid @RequestBody ClubScoreRecordMutationRequest request) {
        return responseFactory.success(scoreService.addClubScore(clubId, request));
    }

    @DeleteMapping("/score-records/{recordId}")
    public ApiResponse<Void> deleteRecord(@PathVariable("clubId") Long clubId,
                                          @PathVariable("recordId") Long recordId) {
        scoreService.deleteClubScoreRecord(clubId, recordId);
        return responseFactory.success(null);
    }

    @GetMapping("/score-rankings")
    public ApiResponse<List<ClubScoreRankingResponse>> listRankings(@PathVariable("clubId") Long clubId,
                                                                    @RequestParam(name = "range", defaultValue = "all") String range) {
        return responseFactory.success(scoreService.getClubRankingsForManager(clubId, range));
    }
}
