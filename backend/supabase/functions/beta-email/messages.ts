export type ApplicationEmailKind = "operator" | "receipt" | "ready" | "paused" | "declined";
export type EmailKind = ApplicationEmailKind | "feedback";
export type FeedbackCategory = "bug" | "suggestion" | "general";

export interface ApplicationEmailJob {
  id: string;
  attempt: number;
  kind: ApplicationEmailKind;
  applicationId: string;
  recipient: string;
  firstName: string | null;
}

export interface FeedbackEmailJob {
  id: string;
  attempt: number;
  kind: "feedback";
  feedbackId: string;
  recipient: string;
  senderEmail: string;
  category: FeedbackCategory;
  rating?: number | null;
  contextNote: string | null;
  message: string;
  submittedAt: string;
}

export type EmailJob = ApplicationEmailJob | FeedbackEmailJob;

export interface EmailConfig {
  origin: string;
  sender: string;
  feedback?: string | undefined;
}

const applicationCopy: Record<ApplicationEmailKind, {
  subject: string;
  before: string;
  action: string;
  after?: string[];
}> = {
  operator: {
    subject: "New Beadles++ beta application",
    before: "A new application is waiting for your review. Sign in with your operator account to check the application and approve or decline it.",
    action: "Review application",
  },
  receipt: {
    subject: "We received your Beadles++ beta application",
    before: "Thanks for applying to the Beadles++ closed beta. Your application is awaiting review. You can check its status using the same university Google account you applied with.",
    action: "Check application status",
  },
  ready: {
    subject: "Your Beadles++ closed beta access is ready",
    before: "Thanks for helping test Beadles++. Sign in with the same university Google account you used to apply.",
    action: "Open Beadles++",
    after: [
      "Please try creating a class with a fictional roster, saving and reopening a draft, publishing a practice session, and previewing a PDF. Use fictional names, rosters, and attendance for every test. Keep actual class attendance in your usual system.",
      "After trying it, please reply with two or three sentences about your experience. What worked well, where did you get stuck, and what would you change first? If you hit a bug, tell me your device, browser, and the step you were on. Please leave student names, real records, and invite links out of your reply.",
      "Thanks for helping me make Beadles++ better for beadles!",
    ],
  },
  paused: {
    subject: "Your Beadles++ application was approved",
    before: "Your application was approved. Manager access is currently paused. You can check whether testing has reopened from your application page.",
    action: "Check beta access",
  },
  declined: {
    subject: "Update on your Beadles++ beta application",
    before: "Thanks for applying. Your application was not approved for the current beta cohort. You can view your status on the application page or reply if you have a question.",
    action: "View application status",
  },
};

const feedbackCategoryLabels: Record<FeedbackCategory, string> = {
  bug: "Bug report",
  suggestion: "Usability suggestion",
  general: "General feedback",
};

const htmlChars: Record<string, string> = {
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
};
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => htmlChars[char] ?? char);

function formatManilaTimestamp(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return `${parsed.toLocaleString("en-PH", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  })} Asia/Manila`;
}

export function makeEmail(job: EmailJob, config: EmailConfig) {
  const from = `Beadles++ <${config.sender}>`;

  if (job.kind === "feedback") {
    const categoryLabel = feedbackCategoryLabels[job.category] ?? "General feedback";
    const submitted = formatManilaTimestamp(job.submittedAt);
    const url = new URL("/", config.origin).href;
    const action = "Open Beadles++";
    const ratingLine =
      typeof job.rating === "number" &&
      Number.isInteger(job.rating) &&
      job.rating >= 1 &&
      job.rating <= 5
        ? `Rating: ${job.rating} / 5 (${"★".repeat(job.rating)}${"☆".repeat(5 - job.rating)})`
        : null;
    const metaLines = [
      `Category: ${categoryLabel}`,
      ...(ratingLine ? [ratingLine] : []),
      `From: ${job.senderEmail}`,
      `Submitted: ${submitted}`,
      ...(job.contextNote ? [`Device or page: ${job.contextNote}`] : []),
    ];
    const text = [
      "Hi John,",
      "New feedback was submitted in Beadles++.",
      metaLines.join("\n"),
      `Message:\n${job.message}`,
      `Reply directly to this email to answer ${job.senderEmail}.`,
      `${action}\n${url}`,
      "Beadles++",
    ].join("\n\n");
    const htmlMeta = metaLines.map((line) => escapeHtml(line)).join("<br>");
    const htmlMessage = escapeHtml(job.message).replace(/\r?\n/g, "<br>");
    const html = [
      "<p>Hi John,</p>",
      "<p>New feedback was submitted in Beadles++.</p>",
      `<p>${htmlMeta}</p>`,
      `<p><strong>Message:</strong><br>${htmlMessage}</p>`,
      `<p>Reply directly to this email to answer ${escapeHtml(job.senderEmail)}.</p>`,
      `<p><a href="${escapeHtml(url)}">${escapeHtml(action)}</a></p>`,
      "<p>Beadles++</p>",
    ].join("");
    return {
      from,
      to: [job.recipient],
      reply_to: job.senderEmail,
      subject: `New Beadles++ feedback (${categoryLabel})`,
      text,
      html,
    };
  }

  const { subject, before, action, after = [] } = applicationCopy[job.kind];
  const isOperator = job.kind === "operator";
  const path = isOperator ? `/beta-review/${job.applicationId}` : job.kind === "ready" ? "/" : "/apply";
  const url = new URL(path, config.origin).href;
  const greeting = `Hi ${isOperator ? "John" : job.firstName ?? "there"},`;
  const signature = isOperator ? "Beadles++" : "John\nBeadles++";
  const text = [greeting, before, `${action}\n${url}`, ...after, signature].join("\n\n");
  const paragraphs = [greeting, before, ...after].map((line) => `<p>${escapeHtml(line)}</p>`);
  paragraphs.splice(2, 0, `<p><a href="${escapeHtml(url)}">${escapeHtml(action)}</a></p>`);
  const html = paragraphs.join("") + `<p>${signature.replace("\n", "<br>")}</p>`;
  return {
    from,
    to: [job.recipient],
    ...(!isOperator && config.feedback ? { reply_to: config.feedback } : {}),
    subject,
    text,
    html,
  };
}
