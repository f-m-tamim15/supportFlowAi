
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    if (req.method !== "POST") {
      throw new Error("Only POST requests are allowed.");
    }

    // 1. Read environment variables
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const geminiKey = Deno.env.get("GEMINI_API_KEY");

    if (!supabaseUrl || !anonKey || !serviceRoleKey || !geminiKey) {
      throw new Error("Server configuration is incomplete.");
    }

    // 2. Verify authentication
    const authHeader = req.headers.get("Authorization");

    if (!authHeader?.startsWith("Bearer ")) {
      throw new Error("You must log in first.");
    }

    const token = authHeader.replace("Bearer ", "");

    const userClient = createClient(supabaseUrl, anonKey, {
      global: {
        headers: { Authorization: authHeader },
      },
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    const {
      data: { user },
      error: authError,
    } = await userClient.auth.getUser(token);

    if (authError || !user) {
      throw new Error("Invalid or expired login session.");
    }

    // 3. Validate request
    const { message, conversationId } = await req.json();

    if (
      typeof message !== "string" ||
      !message.trim() ||
      message.length > 10000 ||
      typeof conversationId !== "string"
    ) {
      throw new Error("Invalid message or conversation ID.");
    }

    // 4. Verify conversation ownership
    const { data: conversation, error: conversationError } =
      await userClient
        .from("conversations")
        .select("id")
        .eq("id", conversationId)
        .eq("user_id", user.id)
        .maybeSingle();

    if (conversationError) throw conversationError;

    if (!conversation) {
      throw new Error("Conversation not found or access denied.");
    }

    // 5. Load conversation history
    const { data: history, error: historyError } =
      await userClient
        .from("message")
        .select("role, content")
        .eq("conversation_id", conversationId)
        .order("created_at", { ascending: false })
        .limit(20);

    if (historyError) throw historyError;

    const messages = (history ?? []).reverse();

    // 6. Build AI prompt
    const conversationContext = messages
      .map((item) => {
        const role =
          item.role === "assistant" ? "AI Assistant" : "User";

        return `${role}: ${item.content}`;
      })
      .join("\n\n");

    const prompt = `
You are SupportFlow AI, a helpful and professional customer support assistant.

Continue the conversation naturally.
Use previous messages as context.
Give clear, accurate and useful answers.
If you do not know something, be honest.

Conversation history:

${conversationContext}

AI Assistant:
`;

    // 7. Call Gemini
    const geminiResponse = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/interactions",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": geminiKey,
        },
        body: JSON.stringify({
          model: "gemini-3.5-flash-lite",
          input: prompt,
        }),
      }
    );

    if (!geminiResponse.ok) {
      const errorText = await geminiResponse.text();
      console.error("Gemini API error:", errorText);
      throw new Error("The AI service could not generate a response.");
    }

    const geminiResult = await geminiResponse.json();

    // 8. Extract AI response
    const answer = geminiResult.steps
      ?.filter(
        (step: { type: string }) =>
          step.type === "model_output"
      )
      .flatMap(
        (step: {
          content?: {
            type: string;
            text?: string;
          }[];
        }) =>
          step.content
            ?.filter((part) => part.type === "text")
            .map((part) => part.text || "") || []
      )
      .join("\n");

    if (!answer?.trim()) {
      throw new Error("Gemini returned an empty response.");
    }

    // 9. Create server-side admin client
    const adminClient = createClient(
      supabaseUrl,
      serviceRoleKey,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      }
    );

    // 10. Save assistant response using server-side permissions
    const { error: saveError } = await adminClient
      .from("message")
      .insert({
        conversation_id: conversationId,
        role: "assistant",
        content: answer,
      });

    if (saveError) {
      console.error("Assistant message save error:", saveError);
      throw new Error("Could not save the AI response.");
    }

    // 11. Return response
    return new Response(
      JSON.stringify({ answer }),
      {
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
        },
        status: 200,
      }
    );

  } catch (error) {
    console.error("Chat function error:", error);

    return new Response(
      JSON.stringify({
        error:
          error instanceof Error
            ? error.message
            : "An unexpected error occurred.",
      }),
      {
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
        },
        status: 400,
      }
    );
  }
});
