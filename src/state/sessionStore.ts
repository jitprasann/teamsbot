/**
 * Session & History Store
 *
 * In-memory store keyed by user AAD ID.
 * Stores: BI cookies, ticket (no fixed expiry — expires on 401/403)
 * Stores: full conversation history (no trimming)
 * Clears on logout or 401/403 re-auth
 */

export interface HistoryEntry {
    role: 'user' | 'bot';
    text: string;
}

export interface UserSession {
    /** Raw cookie string captured from BI login redirect */
    cookies: string;
    /** Ticket value captured from BI login redirect */
    ticket: string;
    /** Full conversation history — never trimmed */
    history: HistoryEntry[];
    /** Timestamp of session creation */
    createdAt: number;
}

class SessionStore {
    private sessions = new Map<string, UserSession>();

    /**
     * Get the session for a user by their AAD Object ID.
     */
    getSession(userId: string): UserSession | undefined {
        return this.sessions.get(userId);
    }

    /**
     * Create or replace the session for a user after successful BI login.
     * Conversation history is preserved across re-auth if desired.
     */
    setSession(userId: string, cookies: string, ticket: string): void {
        const existing = this.sessions.get(userId);
        this.sessions.set(userId, {
            cookies,
            ticket,
            // Preserve history on re-login (e.g., after 401) so the user doesn't lose context
            history: existing?.history ?? [],
            createdAt: Date.now(),
        });
    }

    /**
     * Check if a user has an active session.
     */
    hasSession(userId: string): boolean {
        return this.sessions.has(userId);
    }

    /**
     * Add a Q&A pair to the user's conversation history.
     */
    addHistory(userId: string, role: 'user' | 'bot', text: string): void {
        const session = this.sessions.get(userId);
        if (session) {
            session.history.push({ role, text });
        }
    }

    /**
     * Get the full conversation history for a user.
     */
    getHistory(userId: string): HistoryEntry[] {
        return this.sessions.get(userId)?.history ?? [];
    }

    /**
     * Clear the session on logout or auth failure (401/403).
     * Optionally clear history too.
     */
    clearSession(userId: string, clearHistory = true): void {
        if (clearHistory) {
            this.sessions.delete(userId);
        } else {
            const session = this.sessions.get(userId);
            if (session) {
                session.cookies = '';
                session.ticket = '';
            }
        }
    }

    /**
     * Clear only the auth credentials (keep history) — used on 401/403.
     */
    invalidateAuth(userId: string): void {
        this.clearSession(userId, false);
    }
}

// Singleton instance
export const sessionStore = new SessionStore();
