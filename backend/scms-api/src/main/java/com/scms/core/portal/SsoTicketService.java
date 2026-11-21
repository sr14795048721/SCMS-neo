package com.scms.core.portal;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.scms.core.common.error.ErrorCode;
import com.scms.core.common.exception.BusinessException;
import com.scms.core.security.AuthenticatedUser;
import com.scms.core.security.CurrentUserProvider;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.time.Instant;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

/**
 * 签发门户单点登录票据。
 *
 * <p>票据结构：{@code base64url(JSON).base64url(HMAC-SHA256(secret, base64url(JSON)))}，
 * 载荷包含 SCMS 用户 ID、用户名、角色与过期时间；云课与物资系统持同一 secret 可验签。</p>
 */
@Service
public class SsoTicketService {

    private static final String HMAC_ALGORITHM = "HmacSHA256";

    private final PortalSsoProperties properties;
    private final CurrentUserProvider currentUserProvider;
    private final ObjectMapper objectMapper;

    public SsoTicketService(PortalSsoProperties properties,
                            CurrentUserProvider currentUserProvider,
                            ObjectMapper objectMapper) {
        this.properties = properties;
        this.currentUserProvider = currentUserProvider;
        this.objectMapper = objectMapper;
    }

    public SsoTicketResponse issueTicket() {
        AuthenticatedUser user = currentUserProvider.getRequiredUser();

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("uid", user.userId());
        payload.put("username", user.username());
        payload.put("role", user.role().name());
        payload.put("exp", Instant.now().getEpochSecond() + properties.getTicketTtlSeconds());
        payload.put("nonce", UUID.randomUUID().toString());

        try {
            String body = base64Url(objectMapper.writeValueAsBytes(payload));
            String signature = base64Url(hmac(body));
            return new SsoTicketResponse(body + "." + signature, properties.getTicketTtlSeconds());
        } catch (GeneralSecurityException | com.fasterxml.jackson.core.JsonProcessingException ex) {
            throw new BusinessException(ErrorCode.SYSTEM_ERROR, "签发单点登录票据失败");
        }
    }

    private byte[] hmac(String body) throws GeneralSecurityException {
        Mac mac = Mac.getInstance(HMAC_ALGORITHM);
        mac.init(new SecretKeySpec(properties.getSecret().getBytes(StandardCharsets.UTF_8), HMAC_ALGORITHM));
        return mac.doFinal(body.getBytes(StandardCharsets.UTF_8));
    }

    private String base64Url(byte[] bytes) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }
}
