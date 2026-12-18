import Head from 'next/head'
import type {ReactNode} from 'react'
import Brand from './brand'

export default function AuthLayout({children, compact = false}: {children: ReactNode; compact?: boolean}) {
    return <>
        <Head><title>StreamCloud V3 — Sign in</title></Head>
        <main className={compact ? 'auth-screen auth-screen-compact' : 'auth-screen'}>
            <div className="auth-layout">
                <header className="auth-intro">
                    <Brand showVersion={false}/>
                    <h1>Ready to play?</h1>
                    <p>Connect your Xbox profile for Remote Play and Cloud Gaming.</p>
                </header>
                <section className="auth-panel" aria-labelledby="auth-heading">
                    {children}
                </section>
            </div>
        </main>
    </>
}
