import { NextResponse } from 'next/server';
import nodemailer from 'nodemailer';

export async function POST(request: Request) {
    try {
        const { recipient, inviteLink, selectedLaw, sessionId } = await request.json();
        if (!recipient || !inviteLink) {
            return NextResponse.json({ status: 'failed', error: 'Recipient and invite link are required.' }, { status: 400 });
        }

        if (!recipient.includes('@')) {
            return NextResponse.json({
                status: 'copied',
                message: `Participant ID "${recipient}" noted. Share the direct link directly or enter an email address to dispatch an email invite.`
            });
        }

        if (!process.env.GMAIL_USER || !process.env.GMAIL_PASS) {
            return NextResponse.json({
                status: 'copied',
                message: `Email credentials are not configured on this host. Copy the direct courtroom link for session ${sessionId}.`
            });
        }

        const transporter = nodemailer.createTransport({
            service: 'gmail',
            auth: {
                user: process.env.GMAIL_USER,
                pass: process.env.GMAIL_PASS,
            },
        });

        await transporter.sendMail({
            from: `"Nyaya AI Courtroom" <${process.env.GMAIL_USER}>`,
            to: recipient,
            subject: `Nyaya AI Virtual Courtroom Summons — ${selectedLaw || 'BNSS Hearing'}`,
            html: `
                <div style="font-family: Arial, sans-serif; padding: 24px; background: #0a0a0a; color: #fff; border: 1px solid #f21c1c; border-radius: 12px; max-width: 560px;">
                    <h2 style="color: #f21c1c; margin-top: 0;">Nyaya AI Virtual Courtroom</h2>
                    <p>You have been invited to join a live judicial hearing under <strong>${selectedLaw || 'Indian Law'}</strong>.</p>
                    <p style="margin: 20px 0;">
                        <a href="${inviteLink}" style="display: inline-block; padding: 12px 22px; background: #f21c1c; color: #fff; text-decoration: none; border-radius: 8px; font-weight: bold;">
                            Enter Courtroom Session
                        </a>
                    </p>
                    <p style="font-size: 12px; color: #999;">Direct Link: ${inviteLink}</p>
                </div>
            `,
        });

        return NextResponse.json({ status: 'sent', message: `Invite email dispatched to ${recipient}.` });
    } catch (error: unknown) {
        const message = error instanceof Error ? error.message : 'Unknown error';
        console.error('Court Invite Email Error:', message);
        return NextResponse.json({ status: 'failed', error: 'Failed to send invite email: ' + message }, { status: 500 });
    }
}
