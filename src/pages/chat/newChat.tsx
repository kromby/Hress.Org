import { FormEvent, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Post } from "../../components";
import { useChatCategories, useCreateChat } from "../../hooks/useChatThreads";
import { useSignOutOnUnauthorized } from "../../hooks/useSignOutOnUnauthorized";
import { ChatCategory } from "../../types/chatThread";
import { isUnauthorized } from "../../utils/httpErrors";

// The longest name the API accepts.
const MAX_NAME_LENGTH = 50;

const CategorySelect = ({
  categories,
  value,
  onChange,
}: {
  categories: ChatCategory[];
  value: string;
  onChange: (value: string) => void;
}) => {
  const options = categories
    .filter((category) => category.canCreate)
    .sort((a, b) => a.name.localeCompare(b.name, "is"));

  return (
    <select
      id="chat-category"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">Veldu flokk</option>
      {options.map(({ id, name }) => (
        <option key={id} value={id}>
          {name}
        </option>
      ))}
    </select>
  );
};

/** Creates a chat that's open to all members, and opens it. */
const NewChat = () => {
  const navigate = useNavigate();
  const categories = useChatCategories();
  const createChat = useCreateChat();
  const [name, setName] = useState("");
  const [categoryID, setCategoryID] = useState("");
  useSignOutOnUnauthorized(categories.error);
  useSignOutOnUnauthorized(createChat.error);

  useEffect(() => {
    document.title = "Nýtt spjall | Hress.Org";
  }, []);

  const canCreate =
    name.trim() !== "" && categoryID !== "" && !createChat.isPending;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!canCreate) return;

    createChat.mutate(
      { name: name.trim(), categoryID: Number(categoryID) },
      { onSuccess: (chat) => navigate(`/chat/${chat.id}`, { replace: true }) }
    );
  };

  return (
    <div id="main">
      <Post
        title="Nýtt spjall"
        body={
          <form onSubmit={handleSubmit}>
            <div className="row gtr-uniform">
              <div className="col-12">
                <label htmlFor="chat-name">Nafn</label>
                <input
                  id="chat-name"
                  type="text"
                  maxLength={MAX_NAME_LENGTH}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <div className="col-12">
                <label htmlFor="chat-category">Flokkur</label>
                <CategorySelect
                  categories={categories.data ?? []}
                  value={categoryID}
                  onChange={setCategoryID}
                />
                {categories.isError ? (
                  <small role="alert">Ekki tókst að sækja flokkana.</small>
                ) : null}
              </div>
              <div className="col-12">
                <button
                  type="submit"
                  className="button large"
                  disabled={!canCreate}
                >
                  {createChat.isPending ? "Stofna…" : "Stofna"}
                </button>
                {createChat.isError && !isUnauthorized(createChat.error) ? (
                  <p role="alert">
                    Ekki tókst að stofna spjallið. Reyndu aftur.
                  </p>
                ) : null}
              </div>
            </div>
          </form>
        }
      />
    </div>
  );
};

export default NewChat;
