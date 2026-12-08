import { Logo } from "@/components/brand/logo";
import { cn } from "@/lib/utils";

/** Branded e-mail rendering (used for previews; stage 2 reuses the same layout for Resend). */
export function EmailFrame({
  subject,
  body,
  to,
  senderName,
  className,
}: {
  subject: string;
  body: string;
  to?: string | null;
  senderName?: string;
  className?: string;
}) {
  return (
    <div className={cn("border border-zinc-200 bg-zinc-50 text-sm", className)}>
      <div className="space-y-1 border-b border-zinc-200 bg-white px-4 py-3 text-xs text-zinc-500">
        {senderName && (
          <p>
            <span className="label-caps mr-2 text-[10px]">De</span>
            {senderName}
          </p>
        )}
        {to !== undefined && (
          <p>
            <span className="label-caps mr-2 text-[10px]">À</span>
            {to ?? <span className="text-red-700">aucune adresse e-mail</span>}
          </p>
        )}
        <p className="text-sm text-black">
          <span className="label-caps mr-2 text-[10px]">Objet</span>
          {subject}
        </p>
      </div>
      <div className="p-3 sm:p-6">
        <div className="mx-auto max-w-lg border border-zinc-200 bg-white">
          <div className="flex justify-center border-b border-zinc-100 py-6">
            <Logo pro={false} />
          </div>
          <div className="px-6 py-6 text-[13px] leading-relaxed whitespace-pre-line break-words text-zinc-800">{linkify(body)}</div>
          <div className="border-t border-zinc-100 bg-zinc-50 px-6 py-4 text-center text-[10px] leading-relaxed text-zinc-400">
            Lymar Dermo Esthetic · 34 Rue Henri Collignon, 17110 Saint-Georges-de-Didonne
            <br />
            <span className="underline">Se désinscrire</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function linkify(text: string) {
  return text.split(/(https?:\/\/\S+)/g).map((part, i) =>
    /^https?:\/\//.test(part) ? (
      <span key={i} className="text-black underline underline-offset-2">
        {part}
      </span>
    ) : (
      part
    ),
  );
}
