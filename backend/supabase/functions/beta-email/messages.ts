export type ApplicationEmailKind = "operator" | "receipt" | "ready" | "access_open" | "paused" | "declined";
export type EmailKind = ApplicationEmailKind | "feedback" | "demo_feedback" | "digest";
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

/** Anonymous public demo feedback: no sender identity, so no reply-to. */
export interface DemoFeedbackEmailJob {
  id: string;
  attempt: number;
  kind: "demo_feedback";
  demoFeedbackId: string;
  recipient: string;
  rating: number | null;
  comment: string | null;
  submittedAt: string;
}

/** Daily operator summary; figures are computed when the job is claimed. */
export interface DigestEmailJob {
  id: string;
  attempt: number;
  kind: "digest";
  recipient: string;
  date: string;
  pendingApplications: number;
  pendingCapacityRequests?: number;
  newApplications: number;
  feedback: number;
  feedbackAverage: number | null;
  demoFeedback: number;
  demoAverage: number | null;
  emailIssues: number;
  errorCount?: number;
  errors?: string[];
  applicationsOpen: boolean;
  managerAccessOpen: boolean;
  appHold: boolean;
}

export type EmailJob = ApplicationEmailJob | FeedbackEmailJob | DemoFeedbackEmailJob | DigestEmailJob;

export interface EmailConfig {
  origin: string;
  sender: string;
  feedback?: string | undefined;
}

const accessGuidance = [
  "Before you enter real names, share the Beadles++ privacy notice and consent message with your classmates (both are on the Privacy page) and get each listed classmate's informed consent. Classmates who decline stay on your usual attendance process.",
  "For your first two meetings, keep your usual attendance sheet as well and check that both match before relying on Beadles++. Share exported PDFs only with your professor through a private channel.",
  "Beadles++ is an independent, optional tool. Your professor's attendance decisions and the university's process stay the same. Reply to this email if anything is unclear or you hit a problem. Please leave student names and invite links out of your reply.",
];

const applicationCopy: Record<ApplicationEmailKind, {
  subject: string;
  before: string;
  action: string;
  after?: string[];
}> = {
  operator: {
    subject: "New Beadles++ beadle application",
    before: "A new beadle application is waiting for your review. Sign in with your operator account to check the application and approve or decline it.",
    action: "Review application",
  },
  receipt: {
    subject: "We received your Beadles++ beadle application",
    before: "Thanks for applying for Beadles++ early access. Your application is awaiting review. You can check its status using the same university Google account you applied with.",
    action: "Check application status",
  },
  ready: {
    subject: "Your Beadles++ beadle access is ready",
    before: "Your application was approved. Sign in with the same university Google account you used to apply.",
    action: "Open Beadles++",
    after: accessGuidance,
  },
  access_open: {
    subject: "Your Beadles++ beadle access is now open",
    before: "Beadle access has opened and your approved application is now active. Sign in with the same university Google account you used to apply.",
    action: "Open Beadles++",
    after: accessGuidance,
  },
  paused: {
    subject: "Your Beadles++ application was approved",
    before: "Your application was approved. Manager access is currently paused. You can check when access reopens from your application page.",
    action: "Check access status",
  },
  declined: {
    subject: "Update on your Beadles++ beadle application",
    before: "Thanks for applying. Your application was not approved at this time. You can view your status on the application page or reply if you have a question.",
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

function ratingText(rating: number | null | undefined): string | null {
  return typeof rating === "number" && Number.isInteger(rating) && rating >= 1 && rating <= 5
    ? `${rating} / 5 (${"★".repeat(rating)}${"☆".repeat(5 - rating)})`
    : null;
}

function plural(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}

function withAverage(count: number, average: number | null, noun: string) {
  return average === null ? plural(count, noun) : `${plural(count, noun)} (average ${average} / 5)`;
}

function isResendSandboxSender(sender: string): boolean {
  return /@resend\.dev$/i.test(sender.trim());
}

export function makeEmail(job: EmailJob, config: EmailConfig) {
  const from = `Beadles++ <${config.sender}>`;
  // Resend's built-in resend.dev sandbox domain enables open tracking on HTML
  // emails and cannot be toggled off per domain; send plain text only instead.
  const plainTextOnly = isResendSandboxSender(config.sender);

  if (job.kind === "digest") {
    const url = new URL("/operator", config.origin).href;
    const action = "Open the operator page";
    const lines = [
      `Pending applications: ${job.pendingApplications}${job.newApplications ? ` (${job.newApplications} new)` : ""}`,
      ...(job.pendingCapacityRequests === undefined ? [] : [`Pending capacity requests: ${job.pendingCapacityRequests}`]),
      `In-app feedback: ${withAverage(job.feedback, job.feedbackAverage, "response")}`,
      `Demo feedback: ${withAverage(job.demoFeedback, job.demoAverage, "response")}`,
      `Emails needing attention: ${job.emailIssues}`,
      ...(job.errorCount === undefined ? [] : [`App errors: ${job.errorCount}`, ...(job.errors ?? [])]),
    ];
    const state = [
      `Beadle applications: ${job.applicationsOpen ? "open" : "closed"}`,
      `New beadle access: ${job.managerAccessOpen ? "open" : "paused"}`,
      `Workspace hold: ${job.appHold ? "on" : "off"}`,
    ];
    const intro = "Here is your Beadles++ summary for the last 24 hours.";
    const text = ["Hi John,", intro, lines.join("\n"), state.join("\n"), `${action}\n${url}`, "Beadles++"].join("\n\n");
    const html = [
      "<p>Hi John,</p>",
      `<p>${intro}</p>`,
      `<p>${lines.map(escapeHtml).join("<br>")}</p>`,
      `<p>${state.map(escapeHtml).join("<br>")}</p>`,
      `<p><a href="${escapeHtml(url)}">${action}</a></p>`,
      "<p>Beadles++</p>",
    ].join("");
    const needsAction = job.pendingApplications || job.pendingCapacityRequests || job.emailIssues || job.errorCount;
    const subjectCounts = [
      plural(job.pendingApplications, "pending application"),
      ...(job.pendingCapacityRequests ? [plural(job.pendingCapacityRequests, "pending capacity request")] : []),
      plural(job.emailIssues, "email issue"),
      ...(job.errorCount ? [plural(job.errorCount, "app error")] : []),
    ];
    return {
      from,
      to: [job.recipient],
      subject: needsAction
        ? `Beadles++ daily summary: ${subjectCounts.join(", ")}`
        : "Beadles++ daily summary",
      text,
      ...(plainTextOnly ? {} : { html }),
    };
  }

  if (job.kind === "demo_feedback") {
    const rating = ratingText(job.rating);
    const url = new URL("/", config.origin).href;
    const metaLines = [
      `Rating: ${rating ?? "No rating"}`,
      `Submitted: ${formatManilaTimestamp(job.submittedAt)}`,
    ];
    const comment = job.comment ?? "No comment.";
    const text = [
      "Hi John,",
      "New feedback was submitted from the public Beadles++ demo. The sender is anonymous.",
      metaLines.join("\n"),
      `Comment:\n${comment}`,
      `Demo feedback figures\n${url}`,
      "Beadles++",
    ].join("\n\n");
    const html = [
      "<p>Hi John,</p>",
      "<p>New feedback was submitted from the public Beadles++ demo. The sender is anonymous.</p>",
      `<p>${metaLines.map((line) => escapeHtml(line)).join("<br>")}</p>`,
      `<p><strong>Comment:</strong><br>${escapeHtml(comment).replace(/\r?\n/g, "<br>")}</p>`,
      `<p><a href="${escapeHtml(url)}">Demo feedback figures</a></p>`,
      "<p>Beadles++</p>",
    ].join("");
    return {
      from,
      to: [job.recipient],
      subject: `New Beadles++ demo feedback (${job.rating ? `${job.rating}/5` : "comment"})`,
      text,
      ...(plainTextOnly ? {} : { html }),
    };
  }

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
      ...(plainTextOnly ? {} : { html }),
    };
  }

  const { subject, before, action, after = [] } = applicationCopy[job.kind];
  const isOperator = job.kind === "operator";
  const path = isOperator ? `/beta-review/${job.applicationId}` : job.kind === "ready" || job.kind === "access_open" ? "/" : "/apply";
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
    ...(plainTextOnly ? {} : { html }),
  };
}
