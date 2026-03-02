/**
 * BI Auth & NLP Query Service
 *
 * - generateLoginUrl(userId): builds the BI login URL with redirect callback
 * - handleAuthCallback(query): captures cookies + ticket from BI redirect
 * - query(question, history, session): calls NLP endpoint with Cookie + ticket headers
 * - isSessionValid(session): checks if ticket is still usable
 */

import axios from 'axios';
import { HistoryEntry, UserSession } from '../state/sessionStore';

// ---------------------------------------------------------------------------
// Environment
// ---------------------------------------------------------------------------
const BI_LOGIN_URL = process.env.BI_LOGIN_URL || 'http://localhost:8080/login';
const BI_NLP_URL = process.env.BI_NLP_URL || 'http://localhost:8080/api/nlp/query';
const BOT_BASE_URL = process.env.BOT_BASE_URL || 'http://localhost:3978';
const AUTH_CALLBACK_PATH = process.env.AUTH_CALLBACK_PATH || '/auth/callback';

// ---------------------------------------------------------------------------
// Login URL Generation
// ---------------------------------------------------------------------------

/**
 * Builds the BI login URL.
 * The BI system should redirect the browser to our /auth/callback after login,
 * passing the ticket as a query parameter and setting cookies in the response.
 *
 * @param userId - The Teams user's AAD Object ID (used to link the callback back to the user)
 */
export function generateLoginUrl(userId: string): string {
    const callbackUrl = `${BOT_BASE_URL}${AUTH_CALLBACK_PATH}?userId=${encodeURIComponent(userId)}`;
    // Append the redirect URL to the BI login page
    const separator = BI_LOGIN_URL.includes('?') ? '&' : '?';
    return `${BI_LOGIN_URL}${separator}redirectUrl=${encodeURIComponent(callbackUrl)}`;
}

// ---------------------------------------------------------------------------
// Auth Callback Data Extraction
// ---------------------------------------------------------------------------

export interface AuthCallbackResult {
    userId: string;
    cookies: string;
    ticket: string;
}

/**
 * Extract auth data from the callback query parameters and headers.
 * The BI system is expected to redirect to /auth/callback with:
 *   - query param: userId (passed through from our login URL)
 *   - query param: ticket (the auth ticket)
 *   - headers: set-cookie (session cookies)
 */
export function extractAuthFromCallback(
    query: Record<string, string>,
    cookieHeader?: string
): AuthCallbackResult | null {
    const userId = query.userId;
    const ticket = query.ticket;

    if (!userId || !ticket) {
        return null;
    }

    return {
        userId,
        cookies: cookieHeader || '',
        ticket,
    };
}

// ---------------------------------------------------------------------------
// NLP Query
// ---------------------------------------------------------------------------

/**
 * Send a question + conversation history to the BI NLP endpoint.
 * Attaches both Cookie header and ticket header per the confirmed contract.
 *
 * @returns Plain text response from the BI NLP service
 * @throws Error with status code on failure (e.g., 401/403 for expired session)
 */
export async function queryNlp(
    question: string,
    history: HistoryEntry[],
    session: UserSession
): Promise<string> {
    try {
        const response = await axios.post(
            BI_NLP_URL,
            {
                question,
                history,
            },
            {
                headers: {
                    'Content-Type': 'application/json',
                    Cookie: session.cookies,
                    ticket: session.ticket,
                },
                // In case BI returns plain text directly
                responseType: 'text',
                transformResponse: [(data) => data],
            }
        );

        return response.data as string;
    } catch (error: any) {
        if (error.response) {
            const status = error.response.status;
            // Re-throw with status so the handler can detect 401/403
            const err = new Error(`BI NLP request failed with status ${status}`);
            (err as any).statusCode = status;
            throw err;
        }
        throw error;
    }
}

// ---------------------------------------------------------------------------
// Session Validation
// ---------------------------------------------------------------------------

/**
 * Check if a session looks valid.
 * Since we use reactive expiry (only on 401/403), this just checks
 * if the ticket and cookies are non-empty.
 */
export function isSessionValid(session: UserSession | undefined): boolean {
    if (!session) return false;
    return !!session.ticket && !!session.cookies;
}
