import './globals.css'

export const metadata = {
    title: 'Sider AI Assistant',
    description: 'AI-powered text assistant',
}

export default function RootLayout({ children }) {
    return (
        <html lang="en">
            <body>{children}</body>
        </html>
    )
}
