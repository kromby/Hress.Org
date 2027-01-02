import "./albumEdit.css";
import { useState, FormEvent } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { Post } from "../../components";
import DatePicker from "react-datepicker";
import { useAuth } from "../../context/auth";
import { useAlbums } from "../../hooks/useAlbums";
import { AlbumEntity } from "../../types/albumEntity";
import { toValidDate } from "../../utils/validDate";

const AlbumEdit: React.FC = () => {
  const { authTokens } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { createAlbum, loading, error } = useAlbums();

  const [albumDate, setAlbumDate] = useState<Date>(new Date());
  const [name, setName] = useState<string>("");
  const [description, setDescription] = useState<string>("");
  const [saved, setSaved] = useState<boolean>(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();

    try {
      const albumData: AlbumEntity = {
        id: 0,
        name,
        description,
        date: albumDate,
        insertedString: "",
        images: { href: "" },
      };

      const album = await createAlbum(albumData);
      setSaved(true);
      navigate(`/album/${album.id}/upload`);
    } catch (error) {
      console.error(error);
    }
  };

  if (authTokens === undefined) {
    navigate("/login", { state: { from: location.pathname } });
    return null;
  }

  return (
    <div id="main">
      <Post
        title="Nýtt albúm"
        description="Búðu til myndaalbúm"
        body={[
          <section key="create">
            <form onSubmit={handleSubmit}>
              <div className="row gtr-uniform">
                <div className="col-6 col-12-small">
                  <label htmlFor="album-name">Nafn</label>
                  <input
                    id="album-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />
                </div>
                <div className="col-6 col-12-small">
                  <label htmlFor="album-date">Dagsetning</label>
                  <DatePicker
                    id="album-date"
                    selected={toValidDate(albumDate)}
                    onChange={(date: Date | null) => {
                      const valid = toValidDate(date);
                      if (valid) setAlbumDate(valid);
                    }}
                    dateFormat="dd.MM.yyyy"
                    className="datepicker-input"
                  />
                </div>
                <div className="col-12">
                  <label htmlFor="album-description">Lýsing</label>
                  <textarea
                    id="album-description"
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                  />
                </div>
                <div className="col-12">
                  {error && (
                    <div className="error">Gat ekki vistað albúm: {error}</div>
                  )}
                  {saved && (
                    <b>
                      Album created!
                      <br />
                    </b>
                  )}
                  <button
                    className="button large"
                    disabled={loading || !name}
                    type="submit"
                  >
                    {loading ? "Er að vista..." : "Vista albúm"}
                  </button>
                </div>
              </div>
            </form>
          </section>,
        ]}
      />
    </div>
  );
};

export default AlbumEdit;
