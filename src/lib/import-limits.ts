/**
 * Shared by the upload button (client-side pre-check) and the server.
 *
 * 4 MB, not 5: Vercel rejects request bodies over 4.5 MB before our code
 * runs, so a larger limit would surface as a platform error page instead of
 * a friendly in-app message.
 */
export const IMPORT_MAX_BYTES = 4 * 1024 * 1024;

export const SUPPORTED_IMPORT_EXTENSIONS = [".txt", ".md", ".docx"] as const;

/** Value for the file input's `accept` attribute. */
export const IMPORT_ACCEPT = ".txt,.md,.markdown,.docx,text/plain,text/markdown";
