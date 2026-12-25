import { useCallback, useEffect } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { Post } from "../../components";
import { useAuth } from "../../context/auth";
import { useCreateEvent } from "../../hooks/useCreateEvent";
import EventForm from "./components/eventForm";
import "./eventEdit.css";

const EventEdit = () => {
  const { authTokens, setAuthTokens } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const createEvent = useCreateEvent();

  const isLoggedIn = Boolean(authTokens?.token);

  useEffect(() => {
    document.title = "Skrá viðburð | Hress.Org";
  }, []);

  const handleUnauthorized = useCallback(() => {
    setAuthTokens?.();
    navigate("/login", {
      state: { from: location.pathname },
      replace: true,
    });
  }, [location.pathname, navigate, setAuthTokens]);

  if (!isLoggedIn) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  return (
    <div id="main">
      <Post
        title="Skrá viðburð"
        body={
          <EventForm
            key="create"
            mode="create"
            isPending={createEvent.isPending}
            onSave={(request) => createEvent.mutateAsync(request)}
            onSavedNavigate={() => navigate("/")}
            onUnauthorized={handleUnauthorized}
          />
        }
      />
    </div>
  );
};

export default EventEdit;
