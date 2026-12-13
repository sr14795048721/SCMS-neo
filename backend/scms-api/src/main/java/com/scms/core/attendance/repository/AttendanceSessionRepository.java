package com.scms.core.attendance.repository;

import com.scms.core.attendance.domain.AttendanceSessionEntity;
import com.scms.core.attendance.domain.AttendanceSessionStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface AttendanceSessionRepository extends JpaRepository<AttendanceSessionEntity, Long> {
    List<AttendanceSessionEntity> findAllByClubIdOrderByCreatedAtDescIdDesc(Long clubId);

    List<AttendanceSessionEntity> findAllByStatusAndEndsAtLessThanEqual(AttendanceSessionStatus status, Instant now);

    List<AttendanceSessionEntity> findAllByStatus(AttendanceSessionStatus status);

    Optional<AttendanceSessionEntity> findByIdAndClubId(Long id, Long clubId);

    Optional<AttendanceSessionEntity> findByShareToken(String shareToken);

    List<AttendanceSessionEntity> findAllByActivityIdInAndStatus(List<Long> activityIds, AttendanceSessionStatus status);

    List<AttendanceSessionEntity> findAllByActivityIdAndStatus(Long activityId, AttendanceSessionStatus status);

    @Modifying
    @Query("""
            delete from AttendanceSessionEntity s
            where not exists (
                select c.id
                from ClubEntity c
                where c.id = s.clubId
            )
            """)
    int deleteOrphanedSessions();
}
