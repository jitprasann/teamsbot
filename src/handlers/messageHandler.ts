/**
 * Message Handler
 *
 * Handles incoming message activities from Teams:
 * - 1:1 chat → process every message
 * - Group chat → only respond when @mentioned
 * - Login flow: sends Adaptive Card with "Login" button → Task Module (iframe)
 * - On 401/403 → clears session, prompts re-login
 * - Sends typing indicator before NLP call
 * - Returns plain-text response
 */

import {
    TurnContext,
    ActivityTypes,
    CardFactory,
    MessageFactory,
    Attachment,
} from 'botbuilder';
import { sessionStore } from '../state/sessionStore';
import {
    generateLoginUrl,
    queryNlp,
    isSessionValid,
} from '../services/biService';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Extract the user's AAD Object ID from the turn context.
 */
function getUserId(context: TurnContext): string {
    return context.activity.from.aadObjectId || context.activity.from.id;
}

/**
 * Strip @mention text from the message in group chats.
 * Returns the cleaned question text.
 */
function stripMentionText(context: TurnContext): string {
    let text = context.activity.text || '';
    const mentions = context.activity.entities?.filter(
        (e) => e.type === 'mention'
    );
    if (mentions) {
        for (const mention of mentions) {
            if (mention.mentioned?.id === context.activity.recipient.id) {
                // Remove the mention text (e.g., "<at>BotName</at>")
                text = text.replace(mention.text || '', '').trim();
            }
        }
    }
    return text.trim();
}

/**
 * Check if the bot was @mentioned (for group chats).
 */
function isBotMentioned(context: TurnContext): boolean {
    const mentions = context.activity.entities?.filter(
        (e) => e.type === 'mention'
    );
    if (!mentions?.length) return false;
    return mentions.some(
        (m) => m.mentioned?.id === context.activity.recipient.id
    );
}

/**
 * Determine if this is a group conversation.
 */
function isGroupChat(context: TurnContext): boolean {
    return (
        context.activity.conversation.conversationType === 'groupChat' ||
        context.activity.conversation.conversationType === 'channel'
    );
}

// ---------------------------------------------------------------------------
// Login Card — Adaptive Card that opens Task Module (iframe)
// ---------------------------------------------------------------------------

function createLoginCard(loginUrl: string, botBaseUrl: string): Attachment {
    const card = {
        type: 'AdaptiveCard',
        $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
        version: '1.4',
        body: [
            {
                type: 'TextBlock',
                text: '🔐 You need to log in to the BI system before I can answer your questions.',
                wrap: true,
                weight: 'Bolder',
            },
            {
                type: 'TextBlock',
                text: 'Click the button below to sign in. A login window will open.',
                wrap: true,
                spacing: 'Small',
            },
        ],
        actions: [
            {
                type: 'Action.Submit',
                title: '🔑 Login',
                data: {
                    msteams: {
                        type: 'task/fetch',
                        data: {
                            taskModule: 'login',
                            loginUrl,
                        },
                    },
                },
            },
            // Fallback: external browser link (Magic Code flow)
            {
                type: 'Action.OpenUrl',
                title: '🌐 Open in Browser',
                url: loginUrl,
            },
        ],
    };

    return CardFactory.adaptiveCard(card);
}

// ---------------------------------------------------------------------------
// Main Handler
// ---------------------------------------------------------------------------

/**
 * Handle an incoming message activity.
 */
export async function handleMessage(context: TurnContext): Promise<void> {
    // Only handle message activities
    if (context.activity.type !== ActivityTypes.Message) return;

    // Group chat: only respond when @mentioned
    if (isGroupChat(context) && !isBotMentioned(context)) {
        return;
    }

    const userId = getUserId(context);
    const question = isGroupChat(context)
        ? stripMentionText(context)
        : (context.activity.text || '').trim();

    // Handle empty messages
    if (!question) {
        await context.sendActivity(
            "👋 Hi! Ask me anything about your data and I'll query the BI system for you."
        );
        return;
    }

    // Handle special commands
    if (question.toLowerCase() === '/logout') {
        sessionStore.clearSession(userId);
        await context.sendActivity(
            '✅ You have been logged out. Send any message to log in again.'
        );
        return;
    }

    // Check for valid session
    const session = sessionStore.getSession(userId);
    if (!isSessionValid(session)) {
        const botBaseUrl = process.env.BOT_BASE_URL || 'http://localhost:3978';
        const loginUrl = generateLoginUrl(userId);
        const card = createLoginCard(loginUrl, botBaseUrl);
        const message = MessageFactory.attachment(card);
        await context.sendActivity(message);
        return;
    }

    // --- User is authenticated: process the NLP query ---

    // Send typing indicator (critical for 10s+ response times)
    await context.sendActivity({ type: ActivityTypes.Typing });

    // Add question to history
    sessionStore.addHistory(userId, 'user', question);
    const history = sessionStore.getHistory(userId);

    try {
        // Call BI NLP service
        const answer = await queryNlp(question, history, session!);

        // Add bot response to history
        sessionStore.addHistory(userId, 'bot', answer);

        // Send plain-text response
        await context.sendActivity(answer);
    } catch (error: any) {
        const statusCode = error.statusCode || error.response?.status;

        if (statusCode === 401 || statusCode === 403) {
            // Session expired — invalidate auth but keep history
            sessionStore.invalidateAuth(userId);

            const loginUrl = generateLoginUrl(userId);
            const botBaseUrl = process.env.BOT_BASE_URL || 'http://localhost:3978';
            const card = createLoginCard(loginUrl, botBaseUrl);

            await context.sendActivity(
                '⚠️ Your BI session has expired. Please log in again.'
            );
            await context.sendActivity(MessageFactory.attachment(card));
        } else {
            console.error('NLP query error:', error);
            await context.sendActivity(
                '❌ Sorry, something went wrong while querying the BI system. Please try again.'
            );
        }
    }
}

// ---------------------------------------------------------------------------
// Task Module (Task/Fetch) Handler
// ---------------------------------------------------------------------------

/**
 * Handle task/fetch invocations (when user clicks the Login button in Adaptive Card).
 * Returns a Task Module response that opens the BI login page in an iframe.
 */
export function handleTaskFetch(context: TurnContext): any {
    const data = context.activity.value?.data;
    const loginUrl = data?.loginUrl || generateLoginUrl(getUserId(context));

    return {
        task: {
            type: 'continue',
            value: {
                title: 'BI Login',
                height: 'large',
                width: 'medium',
                url: loginUrl,
                fallbackUrl: loginUrl,
            },
        },
    };
}

/**
 * Handle task/submit invocations (when the Task Module closes after login).
 */
export async function handleTaskSubmit(context: TurnContext): Promise<any> {
    const userId = getUserId(context);
    const session = sessionStore.getSession(userId);

    if (isSessionValid(session)) {
        await context.sendActivity(
            '✅ You are now logged in! Go ahead and ask your question.'
        );
    } else {
        await context.sendActivity(
            '⚠️ Login was not completed. Please try again.'
        );
    }

    // Return null to close the task module
    return null;
}
