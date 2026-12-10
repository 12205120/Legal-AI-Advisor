import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { dbQuery } from '../../../lib/auth_db';

export async function POST(request: Request) {
    try {
        const body = await request.json();
        const { email, password } = body;

        if (!email || !password) {
            return NextResponse.json({ status: 'error', error: 'Email and password are required' }, { status: 400 });
        }

        const user = await dbQuery(`SELECT * FROM users WHERE email = ?`, [email]);

        if (!user) {
            return NextResponse.json({ status: 'error', error: 'Invalid credentials' }, { status: 401 });
        }

        const storedPassword = String(user.password || '');
        const isValid = storedPassword.startsWith('$2')
            ? await bcrypt.compare(String(password), storedPassword)
            : storedPassword === String(password);

        if (isValid) {
            const safeUser = { ...user };
            delete safeUser.password;
            return NextResponse.json({ status: 'success', user: safeUser });
        } else {
            return NextResponse.json({ status: 'error', error: 'Invalid credentials' }, { status: 401 });
        }
    } catch (error: unknown) {
        const message = error instanceof Error ? error.message : 'Unknown error';
        console.error('Login API Error:', error);
        return NextResponse.json({ status: 'error', error: message }, { status: 500 });
    }
}
