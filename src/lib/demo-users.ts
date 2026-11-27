/** Seeded demo accounts. Shown on the login page so reviewers can switch users in one click. */
export const DEMO_PASSWORD = "demo1234";

export const DEMO_USERS = [
  { name: "Alice Johnson", email: "alice@ajaia.test", blurb: "Owns the welcome doc" },
  { name: "Bob Martinez", email: "bob@ajaia.test", blurb: "Editor on Alice's doc" },
  { name: "Carol Nguyen", email: "carol@ajaia.test", blurb: "No access (shows a 404)" },
] as const;
