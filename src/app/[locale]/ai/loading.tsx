// PATH: src/app/[locale]/ai/loading.tsx
// Conversation bubbles while the assistant answers.
import { RouteLoading } from '@/components/ui/route-loading';

export default function AiLoading() {
  return <RouteLoading variant="chat" count={4} />;
}
