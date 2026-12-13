package com.scms.core.auth.repository;

import com.scms.core.auth.domain.LoginLockoutEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

public interface LoginLockoutRepository extends JpaRepository<LoginLockoutEntity, String> {

    List<LoginLockoutEntity> findAllByUsernameIn(Collection<String> usernames);
}
