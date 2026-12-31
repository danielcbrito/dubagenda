import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { AuthRedirectGuard, MaintenanceWrapper } from "@/components/AppGuards";
import { RootLayout } from "@/components/RootLayout";
import { SupportChatBubble } from "@/components/support/SupportChatBubble";
const SupportChat = lazy(() => import("@/pages/SupportChat"));
export const Route = createFileRoute("/suporte")({ head: ({ params }) => ({ links: [{ rel: "canonical", href: "https://dubagenda.lovable.app" + "/suporte" }], meta: [{ property: "og:url", content: "https://dubagenda.lovable.app" + "/suporte" }] }), ssr: false, component: RoutePage });
function RoutePage() { return <AuthRedirectGuard><MaintenanceWrapper><RootLayout><SupportChat /></RootLayout><SupportChatBubble /></MaintenanceWrapper></AuthRedirectGuard>; }
