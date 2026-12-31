import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { AuthRedirectGuard, MaintenanceWrapper } from "@/components/AppGuards";
import { RootLayout } from "@/components/RootLayout";
import { SupportChatBubble } from "@/components/support/SupportChatBubble";
const BarbershopFotos = lazy(() => import("@/pages/BarbershopFotos"));
export const Route = createFileRoute("/b_/$slug_/fotos")({ head: ({ params }) => ({ links: [{ rel: "canonical", href: "https://dubagenda.lovable.app" + "/b/" + encodeURIComponent(params.slug) + "/fotos" }], meta: [{ property: "og:url", content: "https://dubagenda.lovable.app" + "/b/" + encodeURIComponent(params.slug) + "/fotos" }] }), ssr: false, component: RoutePage });
function RoutePage() { return <AuthRedirectGuard><MaintenanceWrapper><RootLayout><BarbershopFotos /></RootLayout><SupportChatBubble /></MaintenanceWrapper></AuthRedirectGuard>; }
