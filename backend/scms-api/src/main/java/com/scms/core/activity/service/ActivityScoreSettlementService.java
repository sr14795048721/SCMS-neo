package com.scms.core.activity.service;

import com.scms.core.registration.domain.RegistrationEntity;
import com.scms.core.registration.domain.RegistrationStatus;
import com.scms.core.registration.repository.RegistrationRepository;
import com.scms.core.score.domain.ScoreRecordEntity;
import com.scms.core.score.domain.ScoreRuleEntity;
import com.scms.core.score.domain.ScoreRuleScope;
import com.scms.core.score.repository.ScoreRecordRepository;
import com.scms.core.score.repository.ScoreRuleRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class ActivityScoreSettlementService {

    private final ScoreRuleRepository scoreRuleRepository;
    private final ScoreRecordRepository scoreRecordRepository;
    private final RegistrationRepository registrationRepository;

    public ActivityScoreSettlementService(ScoreRuleRepository scoreRuleRepository,
                                          ScoreRecordRepository scoreRecordRepository,
                                          RegistrationRepository registrationRepository) {
        this.scoreRuleRepository = scoreRuleRepository;
        this.scoreRecordRepository = scoreRecordRepository;
        this.registrationRepository = registrationRepository;
    }

    /**
     * 活动结束后按选定的积分规则，为已通过报名的学生统一加分。
     * 同一活动的旧积分记录会先被清除，保证重复关团不会重复加分。
     */
    @Transactional
    public int settle(Long activityId, Long clubId, String title, Long scoreRuleId, Long operatorUserId) {
        if (scoreRuleId == null) {
            return 0;
        }
        ScoreRuleEntity rule = scoreRuleRepository.findById(scoreRuleId).orElse(null);
        if (rule == null || !isRuleApplicable(rule, clubId)) {
            return 0;
        }

        List<RegistrationEntity> registrations = registrationRepository
                .findByActivityIdAndStatusOrderByCreatedAtDesc(activityId, RegistrationStatus.REGISTERED);
        scoreRecordRepository.deleteAllByActivityId(activityId);

        int settled = 0;
        for (RegistrationEntity registration : registrations) {
            ScoreRecordEntity record = new ScoreRecordEntity();
            record.setClubId(clubId);
            record.setUserId(registration.getUserId());
            record.setRuleId(rule.getId());
            record.setActivityId(activityId);
            record.setScoreDelta(rule.getScoreDelta());
            record.setReason("活动积分：" + title);
            record.setOperatorUserId(operatorUserId);
            scoreRecordRepository.save(record);
            settled++;
        }
        return settled;
    }

    private boolean isRuleApplicable(ScoreRuleEntity rule, Long clubId) {
        if (rule.getScopeType() == ScoreRuleScope.GLOBAL) {
            return true;
        }
        return rule.getScopeType() == ScoreRuleScope.CLUB && rule.getClubId() != null && rule.getClubId().equals(clubId);
    }
}
