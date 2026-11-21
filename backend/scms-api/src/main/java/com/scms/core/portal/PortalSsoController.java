package com.scms.core.portal;

import com.scms.core.common.api.ApiResponse;
import com.scms.core.common.web.ApiResponseFactory;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 门户 SSO 接口：为已登录的 SCMS 用户签发一次性票据。
 */
@RestController
@RequestMapping("/api/v1/portal")
public class PortalSsoController {

    private final SsoTicketService ssoTicketService;
    private final ApiResponseFactory responseFactory;

    public PortalSsoController(SsoTicketService ssoTicketService,
                               ApiResponseFactory responseFactory) {
        this.ssoTicketService = ssoTicketService;
        this.responseFactory = responseFactory;
    }

    @PostMapping("/sso-ticket")
    public ApiResponse<SsoTicketResponse> issueTicket() {
        return responseFactory.success(ssoTicketService.issueTicket());
    }
}
