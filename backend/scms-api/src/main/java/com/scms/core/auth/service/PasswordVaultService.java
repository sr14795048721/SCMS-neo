package com.scms.core.auth.service;

import com.scms.core.auth.domain.StudentPasswordVaultEntity;
import com.scms.core.auth.repository.StudentPasswordVaultRepository;
import com.scms.core.security.JwtProperties;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import javax.crypto.Cipher;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;

/**
 * 学生密码可逆副本：AES-256-GCM 加密落库，供教师端查看。
 * 密钥取 SCMS_PASSWORD_VAULT_KEY，缺省时由 JWT_SECRET 派生；
 * 只保存该功能上线后新设置的密码，历史密码无法还原，教师可直接重置。
 */
@Service
public class PasswordVaultService {

    private static final String CIPHER_TRANSFORMATION = "AES/GCM/NoPadding";
    private static final int GCM_TAG_BITS = 128;
    private static final int IV_BYTES = 12;
    private static final String KEY_DERIVATION_SUFFIX = ":scms-password-vault";

    private final StudentPasswordVaultRepository repository;
    private final SecretKey secretKey;
    private final SecureRandom secureRandom = new SecureRandom();

    public PasswordVaultService(StudentPasswordVaultRepository repository,
                                JwtProperties jwtProperties,
                                @Value("${scms.security.password-vault-key:${SCMS_PASSWORD_VAULT_KEY:}}") String configuredKey) {
        this.repository = repository;
        this.secretKey = resolveKey(configuredKey, jwtProperties.getSecret());
    }

    @Transactional
    public void save(Long userId, String rawPassword) {
        if (userId == null || rawPassword == null || rawPassword.isBlank()) {
            return;
        }
        StudentPasswordVaultEntity entity = repository.findById(userId).orElseGet(() -> {
            StudentPasswordVaultEntity created = new StudentPasswordVaultEntity();
            created.setUserId(userId);
            return created;
        });
        entity.setPasswordEncrypted(encrypt(rawPassword));
        repository.save(entity);
    }

    /**
     * 批量解密学生密码；解密失败的条目（历史脏数据等）按缺失处理。
     */
    @Transactional(readOnly = true)
    public Map<Long, String> revealAll(Collection<Long> userIds) {
        Map<Long, String> result = new LinkedHashMap<>();
        if (userIds == null || userIds.isEmpty()) {
            return result;
        }
        for (StudentPasswordVaultEntity entity : repository.findAllByUserIdIn(userIds)) {
            decrypt(entity.getPasswordEncrypted()).ifPresent(password -> result.put(entity.getUserId(), password));
        }
        return result;
    }

    private SecretKey resolveKey(String configuredKey, String jwtSecret) {
        String source = configuredKey == null || configuredKey.isBlank() ? jwtSecret : configuredKey;
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] keyBytes = digest.digest((source + KEY_DERIVATION_SUFFIX).getBytes(StandardCharsets.UTF_8));
            return new SecretKeySpec(keyBytes, "AES");
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("password vault key derivation failed", exception);
        }
    }

    private String encrypt(String raw) {
        try {
            byte[] iv = new byte[IV_BYTES];
            secureRandom.nextBytes(iv);
            Cipher cipher = Cipher.getInstance(CIPHER_TRANSFORMATION);
            cipher.init(Cipher.ENCRYPT_MODE, secretKey, new GCMParameterSpec(GCM_TAG_BITS, iv));
            byte[] encrypted = cipher.doFinal(raw.getBytes(StandardCharsets.UTF_8));
            byte[] payload = ByteBuffer.allocate(iv.length + encrypted.length)
                    .put(iv)
                    .put(encrypted)
                    .array();
            return Base64.getEncoder().encodeToString(payload);
        } catch (Exception exception) {
            throw new IllegalStateException("password vault encrypt failed", exception);
        }
    }

    private Optional<String> decrypt(String stored) {
        if (stored == null || stored.isBlank()) {
            return Optional.empty();
        }
        try {
            byte[] payload = Base64.getDecoder().decode(stored);
            if (payload.length <= IV_BYTES) {
                return Optional.empty();
            }
            byte[] iv = new byte[IV_BYTES];
            byte[] encrypted = new byte[payload.length - IV_BYTES];
            ByteBuffer.wrap(payload).get(iv).get(encrypted);
            Cipher cipher = Cipher.getInstance(CIPHER_TRANSFORMATION);
            cipher.init(Cipher.DECRYPT_MODE, secretKey, new GCMParameterSpec(GCM_TAG_BITS, iv));
            return Optional.of(new String(cipher.doFinal(encrypted), StandardCharsets.UTF_8));
        } catch (Exception exception) {
            return Optional.empty();
        }
    }
}
