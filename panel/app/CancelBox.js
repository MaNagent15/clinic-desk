// "Cancel" that asks for a reason first (no JavaScript needed). `action` is a server action that receives the form.
export default function CancelBox({ action }) {
  return (
    <details className="cancel">
      <summary className="btn danger">لغو</summary>
      <form action={action} className="inline">
        <input name="reason" required minLength={3} placeholder="دلیل لغو (لازم است)" />
        <button className="danger" type="submit">تأیید لغو</button>
      </form>
    </details>
  );
}
