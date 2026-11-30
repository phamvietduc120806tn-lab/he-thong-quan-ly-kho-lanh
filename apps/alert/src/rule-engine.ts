import { AlertType, AlertSeverity, AlertStatus, Threshold } from '@coldchain/shared';

export interface EvaluationInput {
  sensorId: string;
  measuredAt: string;
  receivedAt: string;
  temperature: number;
  humidity: number;
  isBackfill: boolean;
}

export interface ViolationResult {
  hasViolation: boolean;
  alertType?: AlertType;
  severity?: AlertSeverity;
  triggerValue?: number;
  thresholdValue?: number;
}

export class AlertRuleEngine {
  // Bộ nhớ theo dõi thời gian bắt đầu vi phạm để xử lý grace period: sensorId:alertType -> startTimeMs
  private violationStartTimes = new Map<string, number>();

  /**
   * Đánh giá số đo với cấu hình ngưỡng áp dụng
   */
  public evaluateReading(input: EvaluationInput, threshold: Threshold): ViolationResult {
    const { temperature, humidity } = input;
    const { tempMin, tempMax, humidityMin, humidityMax, gracePeriodSeconds = 0 } = threshold;

    let candidateViolation: { alertType: AlertType; triggerValue: number; thresholdValue: number } | null = null;

    if (temperature > tempMax) {
      candidateViolation = { alertType: AlertType.TEMP_HIGH, triggerValue: temperature, thresholdValue: tempMax };
    } else if (temperature < tempMin) {
      candidateViolation = { alertType: AlertType.TEMP_LOW, triggerValue: temperature, thresholdValue: tempMin };
    } else if (humidity > humidityMax) {
      candidateViolation = { alertType: AlertType.HUMIDITY_HIGH, triggerValue: humidity, thresholdValue: humidityMax };
    } else if (humidity < humidityMin) {
      candidateViolation = { alertType: AlertType.HUMIDITY_LOW, triggerValue: humidity, thresholdValue: humidityMin };
    }

    if (!candidateViolation) {
      // Không vi phạm -> xóa bộ nhớ grace period cho cảm biến này
      for (const key of this.violationStartTimes.keys()) {
        if (key.startsWith(`${input.sensorId}:`)) {
          this.violationStartTimes.delete(key);
        }
      }
      return { hasViolation: false };
    }

    // Xử lý Grace Period (thời gian trễ cấu hình được, mặc định 0)
    const violationKey = `${input.sensorId}:${candidateViolation.alertType}`;
    const nowMs = new Date(input.measuredAt).getTime();

    if (gracePeriodSeconds > 0) {
      if (!this.violationStartTimes.has(violationKey)) {
        this.violationStartTimes.set(violationKey, nowMs);
        // Chưa vượt quá thời gian trễ cho phép -> Chưa phát cảnh báo
        return { hasViolation: false };
      }

      const elapsedSeconds = (nowMs - this.violationStartTimes.get(violationKey)!) / 1000;
      if (elapsedSeconds < gracePeriodSeconds) {
        return { hasViolation: false };
      }
    }

    // Xác định mức độ nghiêm trọng (Severity)
    // Nếu vượt ngưỡng nhiệt độ > 3 độ C hoặc là kho vắc-xin -> CRITICAL, ngược lại WARNING
    const isExtreme = Math.abs(candidateViolation.triggerValue - candidateViolation.thresholdValue) >= 3.0;
    const severity = isExtreme ? AlertSeverity.CRITICAL : AlertSeverity.WARNING;

    return {
      hasViolation: true,
      alertType: candidateViolation.alertType,
      severity,
      triggerValue: candidateViolation.triggerValue,
      thresholdValue: candidateViolation.thresholdValue,
    };
  }

  /**
   * Kiểm tra điều kiện phục hồi có áp dụng độ trễ trễ (Hysteresis)
   */
  public shouldResolveAlert(
    currentValue: number,
    alertType: AlertType,
    threshold: Threshold
  ): boolean {
    const hysteresis = threshold.hysteresis || 0.5;

    switch (alertType) {
      case AlertType.TEMP_HIGH:
        // Nhiệt độ phải giảm hẳn xuống dưới (tempMax - hysteresis) mới coi là phục hồi an toàn
        return currentValue <= (threshold.tempMax - hysteresis);

      case AlertType.TEMP_LOW:
        // Nhiệt độ phải tăng hẳn lên trên (tempMin + hysteresis)
        return currentValue >= (threshold.tempMin + hysteresis);

      case AlertType.HUMIDITY_HIGH:
        return currentValue <= (threshold.humidityMax - hysteresis);

      case AlertType.HUMIDITY_LOW:
        return currentValue >= (threshold.humidityMin + hysteresis);

      default:
        return false;
    }
  }

  public clearGracePeriod(sensorId: string) {
    for (const key of this.violationStartTimes.keys()) {
      if (key.startsWith(`${sensorId}:`)) {
        this.violationStartTimes.delete(key);
      }
    }
  }
}
