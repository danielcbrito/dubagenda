import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { AuthRedirectGuard, MaintenanceWrapper } from "@/components/AppGuards";
import { RootLayout } from "@/components/RootLayout";
import { SupportChatBubble } from "@/components/support/SupportChatBubble";
const ConviteRedirect = lazy(() => import("@/pages/ConviteRedirect"));
export const Route = createFileRoute("/$slug_/$code")({ head: ({ params }) => ({ links: [{ rel: "canonical", href: "https://dubagenda.lovable.app" + "/" + encodeURIComponent(params.slug) + "/" + encodeURIComponent(params.code) }], meta: [{ property: "og:url", content: "https://dubagenda.lovable.app" + "/" + encodeURIComponent(params.slug) + "/" + encodeURIComponent(params.code) }] }), ssr: false, component: RoutePage });
function RoutePage() { return <AuthRedirectGuard><MaintenanceWrapper><RootLayout><ConviteRedirect /></RootLayout><SupportChatBubble /></MaintenanceWrapper></AuthRedirectGuard>; }
