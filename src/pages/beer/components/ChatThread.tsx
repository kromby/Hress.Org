import Chat from "../../../components/chat/chat";
import { useBeerChat } from "../hooks/useBeerApi";
import { useHressAuth, useHressPhotos } from "../hress";

interface ChatThreadProps {
  seasonID: string;
  beerID: string;
  beerName: string;
  // Messages can only be posted while the season is open.
  isOpen: boolean;
}

// The beer's chat, as its own post under the beer. Everyone sees it, rated or
// not, also after the season has ended. Its photos go in the beer album.
const ChatThread = ({
  seasonID,
  beerID,
  beerName,
  isOpen,
}: ChatThreadProps) => {
  const { userID } = useHressAuth();
  const { uploadPhoto, addToAlbum } = useHressPhotos();
  const chat = useBeerChat(seasonID, beerID);

  return (
    <Chat
      chat={chat}
      userID={userID}
      photos={{ name: beerName, upload: uploadPhoto, afterUpload: addToAlbum }}
      composerLabel="Skilaboð um bjórinn"
      composerPlaceholder="Hvað finnst þér um bjórinn?"
      closedReason={
        isOpen ? undefined : "Tímabilið er búið og ekki hægt að senda skilaboð."
      }
    />
  );
};

export default ChatThread;
