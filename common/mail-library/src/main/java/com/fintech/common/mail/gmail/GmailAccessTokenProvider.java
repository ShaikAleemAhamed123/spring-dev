package com.fintech.common.mail.gmail;

@FunctionalInterface
interface GmailAccessTokenProvider {

    /**
     * Returns a valid access token, forcing a new OAuth exchange when requested.
     */
    String accessToken(boolean forceRefresh);
}
