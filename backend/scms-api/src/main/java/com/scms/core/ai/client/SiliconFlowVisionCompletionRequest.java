package com.scms.core.ai.client;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.util.List;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record SiliconFlowVisionCompletionRequest(
        String model,
        List<Message> messages
) {
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Message(
            String role,
            List<Content> content
    ) {
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Content(
            String type,
            String text,
            @JsonProperty("image_url")
            ImageUrl imageUrl
    ) {
    }

    public record ImageUrl(
            String url
    ) {
    }
}
