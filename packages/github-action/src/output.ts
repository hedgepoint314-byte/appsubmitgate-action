export function annotation(kind: "error" | "warning", message: string) {
  return "::" + kind + " title=AppSubmitGate::" +
    message.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A");
}

export function outcome(code: number) {
  switch (code) {
    case 0: return "Scan passed.";
    case 1: return "Scan reached the configured severity threshold.";
    case 2: return "Scan configuration or input is invalid.";
    case 3: return "Scan authentication or API request failed.";
    default: return "Scan needs additional evidence.";
  }
}

export function summary(code: number) {
  return "### AppSubmitGate\n\n" + outcome(code) + "\n";
}
