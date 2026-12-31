import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { AuthRedirectGuard, MaintenanceWrapper } from "@/components/AppGuards";
import { RootLayout } from "@/components/RootLayout";
import { SupportChatBubble } from "@/components/support/SupportChatBubble";
const ResetPassword = lazy(() => import("@/pages/ResetPassword"));
export const Route = createFileRoute("/resetar-senha")({ head: ({ params }) => ({ links: [{ rel: "canonical", href: "https://dubagenda.lovable.app" + "/resetar-senha" }], meta: [{ property: "og:url", content: "https://dubagenda.lovable.app" + "/resetar-senha" }] }), ssr: false, component: RoutePage });
function RoutePage() { return <AuthRedirectGuard><MaintenanceWrapper><RootLayout><ResetPassword /></RootLayout><SupportChatBubble /></MaintenanceWrapper></AuthRedirectGuard>; }
