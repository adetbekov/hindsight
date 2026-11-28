import { redirect } from "next/navigation";
import { isoDate } from "@/lib/day";
import { href } from "@/lib/url";

export default async function Today({ searchParams }: { searchParams: Promise<Record<string, string | string[]>> }) {
  redirect(href(`/day/${isoDate(new Date())}`, await searchParams));
}
