/**
 * Teams BI NLP Bot — Entry Point
 *
 * Sets up an Express HTTP server with:
 * - Bot Framework adapter (supports LOCAL_MODE and Azure mode)
 * - /api/messages route for Teams webhook
 * - /auth/callback route for BI login redirect
 * - Task Module (task/fetch, task/submit) handlers
 */

import dotenv from 'dotenv';
dotenv.config();

import express, { Request, Response } from 'express';
import path from 'path';
import {
    CloudAdapter,
    ConfigurationBotFrameworkAuthentication,
    TurnContext,
    ActivityTypes,
    InvokeResponse,
} from 'botbuilder';
import { handleMessage, handleTaskFetch, handleTaskSubmit } from './handlers/messageHandler';
import { extractAuthFromCallback } from './services/biService';
import { sessionStore } from './state/sessionStore';

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

const PORT = process.env.PORT || 3978;
const LOCAL_MODE = (process.env.LOCAL_MODE || 'true').toLowerCase() === 'true';

// Bot Framework auth settings
// LOCAL_MODE=true  → no Azure credentials needed (for local testing)
// LOCAL_MODE=false → requires MICROSOFT_APP_ID + MICROSOFT_APP_PASSWORD
const botFrameworkAuth = new ConfigurationBotFrameworkAuthentication(
    LOCAL_MODE ? {} : {
        MicrosoftAppId: process.env.MICROSOFT_APP_ID || '',
    }
);

const adapter = new CloudAdapter(botFrameworkAuth);

// Error handler
adapter.onTurnError = async (context: TurnContext, error: Error) => {
    console.error(`[onTurnError] ${error.message}`, error);
    await context.sendActivity(
        '❌ The bot encountered an error. Please try again.'
    );
};

// ---------------------------------------------------------------------------
// Express App
// ---------------------------------------------------------------------------

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ---------------------------------------------------------------------------
// Route: Bot Messages Endpoint (Teams → Bot)
// ---------------------------------------------------------------------------

app.post('/api/messages', async (req: Request, res: Response) => {
    await adapter.process(req, res, async (context: TurnContext) => {
        // Handle message activities
        if (context.activity.type === ActivityTypes.Message) {
            await handleMessage(context);
        }

        // Handle invoke activities (Task Module open/close)
        if (context.activity.type === ActivityTypes.Invoke) {
            let responseBody: any = null;

            if (context.activity.name === 'task/fetch') {
                responseBody = handleTaskFetch(context);
            } else if (context.activity.name === 'task/submit') {
                responseBody = await handleTaskSubmit(context);
            }

            // Send invoke response
            if (responseBody !== null && responseBody !== undefined) {
                const invokeResponse: InvokeResponse = {
                    status: 200,
                    body: responseBody,
                };
                await context.sendActivity({
                    type: ActivityTypes.InvokeResponse,
                    value: invokeResponse,
                });
            }
        }

        // Handle conversation update (welcome message)
        if (context.activity.type === ActivityTypes.ConversationUpdate) {
            const membersAdded = context.activity.membersAdded || [];
            for (const member of membersAdded) {
                if (member.id !== context.activity.recipient.id) {
                    await context.sendActivity(
                        '👋 Hello! I\'m your BI assistant. Ask me anything about your data and I\'ll query the BI system for you.\n\n' +
                        'You\'ll be asked to log in on your first question. Type `/logout` to sign out.'
                    );
                }
            }
        }
    });
});

// ---------------------------------------------------------------------------
// Route: Auth Callback (BI login redirect lands here)
// ---------------------------------------------------------------------------

app.get('/auth/callback', (req: Request, res: Response) => {
    const query = req.query as Record<string, string>;
    const cookieHeader = req.headers.cookie || '';

    const authResult = extractAuthFromCallback(query, cookieHeader);

    if (authResult) {
        // Store the session
        sessionStore.setSession(authResult.userId, authResult.cookies, authResult.ticket);
        console.log(`[auth] Session created for user ${authResult.userId}`);
    } else {
        console.warn('[auth] Auth callback received but missing userId or ticket', query);
    }

    // Serve the callback HTML page (closes Task Module or shows Magic Code)
    res.sendFile(path.join(__dirname, 'auth', 'authCallback.html'));
});

// ---------------------------------------------------------------------------
// Route: Health Check
// ---------------------------------------------------------------------------

app.get('/', (_req: Request, res: Response) => {
    res.json({
        status: 'ok',
        bot: 'Teams BI NLP Bot',
        mode: LOCAL_MODE ? 'local' : 'azure',
        timestamp: new Date().toISOString(),
    });
});

// ---------------------------------------------------------------------------
// Start Server
// ---------------------------------------------------------------------------

app.listen(PORT, () => {
    console.log('='.repeat(60));
    console.log(`  Teams BI NLP Bot`);
    console.log(`  Mode: ${LOCAL_MODE ? 'LOCAL (no Azure credentials)' : 'AZURE'}`);
    console.log(`  Server: http://localhost:${PORT}`);
    console.log(`  Messages endpoint: http://localhost:${PORT}/api/messages`);
    console.log(`  Auth callback: http://localhost:${PORT}/auth/callback`);
    console.log('='.repeat(60));

    if (LOCAL_MODE) {
        console.log();
        console.log('  ℹ️  Running in LOCAL_MODE. To switch to Azure:');
        console.log('      1. Set LOCAL_MODE=false in .env');
        console.log('      2. Set MICROSOFT_APP_ID and MICROSOFT_APP_PASSWORD in .env');
        console.log('      3. Restart the bot');
        console.log();
    }
});
