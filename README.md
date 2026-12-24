# SupportFlow AI

An AI-powered customer support chat application built with React, TypeScript, Supabase, and Google Gemini.

**Live Demo:** https://support-flow-ai-nine.vercel.app/
## Project Links

- **Live Demo:** https://support-flow-ai-nine.vercel.app/
- **GitHub Repository:** https://github.com/f-m-tamim15/supportFlowAi

## Features

- User authentication and account management
- AI-powered conversations using Google Gemini
- Create and manage multiple conversations
- Rename and delete conversations
- Persistent message history
- Supabase PostgreSQL database
- Row Level Security (RLS)
- Supabase Edge Functions
- Loading indicators and error handling
- Responsive chat interface

## Tech Stack

**Frontend**
- React
- TypeScript
- Vite
- CSS

**Backend and Database**
- Supabase
- PostgreSQL
- Supabase Authentication
- Supabase Edge Functions
- Row Level Security

**AI Integration**
- Google Gemini API

**Deployment**
- Vercel
- GitHub

## Architecture

1. React frontend handles the chat interface and authentication.
2. Supabase Authentication manages user sessions.
3. PostgreSQL stores conversations and messages.
4. Row Level Security protects user-owned data.
5. Supabase Edge Functions authenticate requests and communicate with Google Gemini.
6. AI responses are stored in the database and displayed in the frontend.

## Run Locally

Clone the repository:

```bash
git clone https://github.com/f-m-tamim15/supportFlowAi.git
```

Enter the project directory:

```bash
cd supportFlowAi
```

Install dependencies:

```bash
npm install
```

Create a `.env.local` file in the project root:

```env
VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_ANON_KEY=your_supabase_publishable_key
```

Start the development server:

```bash
npm run dev
```

## Production Build

```bash
npm run build
```

## Security

- Supabase Row Level Security protects user data.
- AI API credentials are stored in Supabase Edge Function secrets.
- Service-role credentials are never exposed in frontend code.

## Developer

**F M Tamim**

GitHub: https://github.com/f-m-tamim15

LinkedIn: https://linkedin.com/in/f-m-tamim-35685b220/

---

Built as a full-stack AI application to explore authentication, database security, serverless functions, and LLM integration.
