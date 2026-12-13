package com.scms.core.activity.domain;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Arrays;
import java.util.List;

/**
 * 长期（周期）活动的开放日规则：
 * WEEKLY 使用 1-7 表示周一到周日，MONTHLY 使用 1-31 表示每月几号，存储为逗号分隔字符串。
 */
public final class ActivityRecurrence {

    public static final ZoneId ZONE = ZoneId.of("Asia/Shanghai");

    private ActivityRecurrence() {
    }

    public static List<Integer> parseDays(String raw) {
        if (raw == null || raw.isBlank()) {
            return List.of();
        }
        return Arrays.stream(raw.split(","))
                .map(String::trim)
                .filter(item -> item.matches("\\d+"))
                .map(Integer::parseInt)
                .distinct()
                .sorted()
                .toList();
    }

    public static String formatDays(List<Integer> days) {
        if (days == null || days.isEmpty()) {
            return null;
        }
        return days.stream().distinct().sorted().map(String::valueOf)
                .reduce((left, right) -> left + "," + right)
                .orElse(null);
    }

    public static boolean matchesToday(ActivityRecurrenceType type, String days, LocalDate today) {
        if (type == null || type == ActivityRecurrenceType.NONE) {
            return false;
        }
        List<Integer> parsed = parseDays(days);
        if (parsed.isEmpty()) {
            return false;
        }
        return switch (type) {
            case WEEKLY -> parsed.contains(today.getDayOfWeek().getValue());
            case MONTHLY -> parsed.contains(today.getDayOfMonth());
            default -> false;
        };
    }

    public static boolean matchesToday(ActivityEntity activity) {
        return matchesToday(activity.getRecurringType(), activity.getRecurringDays(), LocalDate.now(ZONE));
    }

    /**
     * 周期场次当日结束时刻：当天 23:59:59。
     */
    public static Instant endOfDayInstant(LocalDate today) {
        return today.atTime(23, 59, 59).atZone(ZONE).toInstant();
    }
}
