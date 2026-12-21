import { redirect } from "next/navigation";

/** The e-mail texts moved to Campagnes → E-mails automatiques; old links land there. */
export default function Page() {
  redirect("/campagnes?vue=auto");
}
