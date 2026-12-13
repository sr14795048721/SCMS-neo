package com.scms.core.auth.service;

import com.scms.core.auth.domain.LoginLockoutEntity;
import com.scms.core.auth.repository.LoginLockoutRepository;
import com.scms.core.common.error.ErrorCode;
import com.scms.core.common.exception.BusinessException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 登录失败封禁：5 分钟内连续失败 5 次即封禁，直到教师解除。
 */
@Service
public class LoginLockoutService {

    public static final int MAX_FAILURES = 5;
    public static final String LOCKED_MESSAGE = "登录失败次数过多，账号已被临时封禁，请联系老师处理";

    private static final Duration FAILURE_WINDOW = Duration.ofMinutes(5);

    private final LoginLockoutRepository loginLockoutRepository;

    public LoginLockoutService(LoginLockoutRepository loginLockoutRepository) {
        this.loginLockoutRepository = loginLockoutRepository;
    }

    @Transactional(readOnly = true)
    public boolean isLocked(String username) {
        LoginLockoutEntity entity = loginLockoutRepository.findById(safeKey(username)).orElse(null);
        return entity != null && entity.getLockedAt() != null;
    }

    /**
     * 登录前校验，若已封禁则直接拒绝并提示联系老师。
     */
    @Transactional(readOnly = true)
    public void assertNotLocked(String username) {
        if (isLocked(username)) {
            throw new BusinessException(ErrorCode.UNAUTHORIZED, LOCKED_MESSAGE);
        }
    }

    /**
     * 记录一次登录失败；滑动窗口内达到上限即封禁。
     * 使用独立事务：登录最终会抛出鉴权异常，若同事务写入会被一起回滚。
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void recordFailure(String username) {
        String key = safeKey(username);
        if (key.isEmpty()) {
            return;
        }
        Instant now = Instant.now();
        LoginLockoutEntity entity = loginLockoutRepository.findById(key).orElseGet(() -> {
            LoginLockoutEntity created = new LoginLockoutEntity();
            created.setUsername(key);
            return created;
        });
        if (entity.getLockedAt() != null) {
            return;
        }
        Instant windowStartedAt = entity.getWindowStartedAt();
        if (windowStartedAt == null || Duration.between(windowStartedAt, now).compareTo(FAILURE_WINDOW) >= 0) {
            entity.setFailedCount(1);
            entity.setWindowStartedAt(now);
        } else {
            entity.setFailedCount(entity.getFailedCount() + 1);
        }
        if (entity.getFailedCount() >= MAX_FAILURES) {
            entity.setLockedAt(now);
            entity.setFailedCount(MAX_FAILURES);
        }
        loginLockoutRepository.save(entity);
    }

    /**
     * 登录成功后清空失败计数。
     */
    @Transactional
    public void recordSuccess(String username) {
        loginLockoutRepository.deleteById(safeKey(username));
    }

    /**
     * 教师解除封禁；独立事务，不受调用方事务回滚影响。
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void clearLock(String username) {
        loginLockoutRepository.findById(safeKey(username)).ifPresent(entity -> {
            entity.setFailedCount(0);
            entity.setWindowStartedAt(null);
            entity.setLockedAt(null);
            loginLockoutRepository.save(entity);
        });
    }

    @Transactional(readOnly = true)
    public Map<String, Boolean> lockedMap(Collection<String> usernames) {
        Map<String, Boolean> result = new LinkedHashMap<>();
        for (String username : usernames) {
            result.put(safeKey(username), false);
        }
        if (result.isEmpty()) {
            return result;
        }
        for (LoginLockoutEntity entity : loginLockoutRepository.findAllByUsernameIn(result.keySet())) {
            result.put(entity.getUsername(), entity.getLockedAt() != null);
        }
        return result;
    }

    private String safeKey(String username) {
        return username == null ? "" : username.trim().toLowerCase(java.util.Locale.ROOT);
    }
}
