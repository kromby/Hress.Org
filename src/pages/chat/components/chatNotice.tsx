import { Post } from "../../../components";

/** A post that says why there is nothing else to show. */
const ChatNotice = ({
  title = "Spjall",
  text,
}: {
  title?: string;
  text: string;
}) => <Post title={title} body={<p>{text}</p>} />;

export default ChatNotice;
