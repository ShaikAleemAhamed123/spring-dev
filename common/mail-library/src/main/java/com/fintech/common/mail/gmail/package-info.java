/**
 * Gmail API mail implementation.
 *
 * <p>{@link com.fintech.common.mail.gmail.GmailApiMailService} is the public
 * entry point. MIME encoding, OAuth token lifecycle, and Gmail HTTPS transport
 * are package-private collaborators behind narrow interfaces
 * ({@code GmailMessageEncoder}, {@code GmailAccessTokenProvider},
 * {@code GmailMessageClient}).</p>
 */
package com.fintech.common.mail.gmail;
