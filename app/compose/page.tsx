import Link from "next/link";
import {
  ArrowLeft,
  ArrowUpRight,
  NotebookPen,
  Feather,
  Play,
} from "lucide-react";
import { AiMark } from "@/components/ex/ai-mark";
import "./create.css";

export default function CreatePage() {
  return (
    <main className="vn-create">
      <header className="vn-floating-header">
        <Link href="/home" aria-label="Back to Home">
          <ArrowLeft size={19} />
        </Link>
        <h1>Create</h1>
        <Link href="/drafts">
          <NotebookPen size={16} />
          Drafts
        </Link>
      </header>
      <section>
        <h2>
          What are you
          <br /> <em>sharing today?</em>
        </h2>
        <div className="vn-options">
          <Link href="/compose/post">
            <span className="vn-print" aria-hidden="true">
              <i />
              <i />
              <i />
              <Feather />
            </span>
            <b>Write a post</b>
            <small>Start a conversation</small>
            <ArrowUpRight />
          </Link>
          <Link href="/compose/video">
            <span className="vn-film" aria-hidden="true">
              <i />
              <i />
              <i />
              <Play fill="currentColor" />
            </span>
            <b>Share a video</b>
            <small>Upload a short clip</small>
            <ArrowUpRight />
          </Link>
        </div>
        <Link className="vn-coauthor" href="/messages/ai">
          <AiMark className="vn-create-mark" />
          <div>
            <b>Draft with VAYROX AI</b>
            <small>Turn an idea into a post you can edit.</small>
          </div>
          <ArrowUpRight />
        </Link>
      </section>
    </main>
  );
}
