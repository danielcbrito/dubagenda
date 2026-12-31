import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { AuthRedirectGuard, MaintenanceWrapper } from "@/components/AppGuards";
import { RootLayout } from "@/components/RootLayout";
import { SupportChatBubble } from "@/components/support/SupportChatBubble";
const SubscriptionPixCheckout = lazy(() => import("@/pages/SubscriptionPixCheckout"));
export const Route = createFileRoute("/cliente_/assinatura-pix")({ head: ({ params }) => ({ links: [{ rel: "canonical", href: "https://dubagenda.lovable.app" + "/cliente/assinatura-pix" }], meta: [{ property: "og:url", content: "https://dubagenda.lovable.app" + "/cliente/assinatura-pix" }] }), ssr: false, component: RoutePage });
function RoutePage() { return <AuthRedirectGuard><MaintenanceWrapper><RootLayout><SubscriptionPixCheckout /></RootLayout><SupportChatBubble /></MaintenanceWrapper></AuthRedirectGuard>; }
