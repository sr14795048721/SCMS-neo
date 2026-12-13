package com.scms.core.auth.repository;

import com.scms.core.auth.domain.StudentPasswordVaultEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

public interface StudentPasswordVaultRepository extends JpaRepository<StudentPasswordVaultEntity, Long> {

    List<StudentPasswordVaultEntity> findAllByUserIdIn(Collection<Long> userIds);
}
