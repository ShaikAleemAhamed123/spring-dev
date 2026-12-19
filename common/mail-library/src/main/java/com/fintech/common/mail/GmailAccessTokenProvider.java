package com.fintech.common.mail;

/**
 * Provides a Gmail API bearer access token from the configured OAuth refresh
 * token, caching it until shortly before expiry.
 */
interface GmailAccessTokenProvider {

    /**
     * Returns a valid access token, forcing a new OAuth exchange when requested.
     */
    String accessToken(boolean forceRefresh);
}
