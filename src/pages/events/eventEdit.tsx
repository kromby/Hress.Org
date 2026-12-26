import { useCallback, useEffect, useRef } from "react";
import {
  Navigate,
  useLocation,
  useNavigate,
  useParams,
} from "react-router-dom";
import { Post } from "../../components";
import { useAuth } from "../../context/auth";
import { useCreateEvent } from "../../hooks/useCreateEvent";
import { useEvent } from "../../hooks/useEvent";
import { useEvents } from "../../hooks/useEvents";
import { useUpdateEvent } from "../../hooks/useUpdateEvent";
import { EventDetail } from "../../types/event";
import EventForm from "./components/eventForm";
import NewEventForm from "./components/newEventForm";
import ManageEventsList from "./components/manageEventsList";
import {
  eventToFormValues,
  getEventErrorMessage,
  isUnauthorizedError,
  parseEventId,
} from "./utils/eventForm";
import "./eventEdit.css";

const NOT_FOUND_MESSAGE = "Viðburður fannst ekki.";

const EventEdit = () => {
  const { authTokens, setAuthTokens } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const params = useParams();
  const address = location.pathname + location.search;

  const { isEdit, eventId, isInvalid } = parseEventId(params.id);
  const isLoggedIn = Boolean(authTokens?.token);

  const existingEvent = useEvent(
    isLoggedIn && !isInvalid ? eventId : undefined
  );
  const eventsList = useEvents({
    includeNotShown: true,
  });
  const createEvent = useCreateEvent();
  const updateEvent = useUpdateEvent(eventId);

  const queryUnauthorized =
    isUnauthorizedError(existingEvent.error) ||
    isUnauthorizedError(eventsList.error);

  const signedOut = useRef(false);

  useEffect(() => {
    signedOut.current = false;
  }, [authTokens]);

  useEffect(() => {
    document.title = `${isEdit ? "Breyta viðburði" : "Skrá viðburð"} | Hress.Org`;
  }, [isEdit]);

  const handleUnauthorized = useCallback(
    (goToLogin = true) => {
      if (signedOut.current) {
        return;
      }
      signedOut.current = true;
      setAuthTokens?.();
      if (!goToLogin) {
        return;
      }
      navigate("/login", {
        state: { from: address },
        replace: true,
      });
    },
    [address, navigate, setAuthTokens]
  );

  useEffect(() => {
    if (isLoggedIn && queryUnauthorized) {
      handleUnauthorized();
    }
  }, [handleUnauthorized, isLoggedIn, queryUnauthorized]);

  // Not the front page: an event that isn't shown there yet would seem not to have been saved.
  const openEvent = (saved: EventDetail) => navigate(`/events/${saved.id}`);

  if (!isLoggedIn) {
    return <Navigate to="/login" state={{ from: address }} replace />;
  }

  if (queryUnauthorized) {
    return null;
  }

  const pageTitle = isEdit ? "Breyta viðburði" : "Skrá viðburð";
  const loadedEvent =
    isEdit && existingEvent.data && existingEvent.data.id === eventId
      ? existingEvent.data
      : undefined;

  const renderFormCard = () => {
    if (!isEdit) {
      return (
        <Post
          title={pageTitle}
          body={
            <NewEventForm
              isPending={createEvent.isPending}
              onSave={(request) => createEvent.mutateAsync(request)}
              onSavedNavigate={openEvent}
              onUnauthorized={handleUnauthorized}
            />
          }
        />
      );
    }

    if (isInvalid) {
      return <Post title={pageTitle} body={<p>{NOT_FOUND_MESSAGE}</p>} />;
    }

    if (existingEvent.isLoading) {
      return <Post title={pageTitle} body={<p>Sæki viðburð...</p>} />;
    }

    if (!loadedEvent) {
      const message = existingEvent.error
        ? getEventErrorMessage(existingEvent.error)
        : NOT_FOUND_MESSAGE;
      return <Post title={pageTitle} body={<p>{message}</p>} />;
    }

    return (
      <Post
        title={pageTitle}
        body={
          <EventForm
            key={`edit-${loadedEvent.id}`}
            mode="edit"
            eventId={loadedEvent.id}
            initialValues={eventToFormValues(loadedEvent)}
            isPending={updateEvent.isPending}
            onSave={(request) => updateEvent.mutateAsync(request)}
            onSavedNavigate={openEvent}
            onUnauthorized={handleUnauthorized}
          />
        }
      />
    );
  };

  return (
    <div id="main">
      <div className="event-edit-layout">
        <div className="event-edit-form-col">{renderFormCard()}</div>
        <aside className="event-edit-list-col">
          <ManageEventsList
            events={eventsList.data}
            isLoading={eventsList.isLoading}
            isError={eventsList.isError}
            currentEventId={eventId}
            isSaving={createEvent.isPending || updateEvent.isPending}
          />
        </aside>
      </div>
    </div>
  );
};

export default EventEdit;
