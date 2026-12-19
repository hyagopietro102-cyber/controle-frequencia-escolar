import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Frequência | Controle escolar',
  description: 'Acompanhe frequência, faltas e margem anual da turma.',
}

const themeBoot = `try{var p=localStorage.getItem('frequencia:theme');if(p==='dark'||p==='light'||p==='system')document.documentElement.dataset.theme=p}catch{}`

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR" data-theme="dark" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: themeBoot }} /></head>
      <body>{children}</body>
    </html>
  )
}
