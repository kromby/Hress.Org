import { useEffect, useState } from 'react';
import config from 'react-global-configuration';
import { useAuth } from '../../../context/auth';
import axios from "axios";

/**
 * Pass `initialActions` when the parent already loaded them (e.g. from the hardhead list
 * response) to avoid one actions request per night.
 * @param {{ id: number, initialActions?: any[] }} props
 */
const HardheadActions = ({ id, initialActions }) => {
    const { authTokens } = useAuth();
    const [data, setData] = useState({
        actions: initialActions ?? [],
        isLoading: false,
        visible: initialActions !== undefined,
    });
    const [lastLoggedIn, setLastLoggedIn] = useState(false);

    useEffect(() => {
        if (initialActions !== undefined) {
            setData({ actions: initialActions, isLoading: false, visible: true });
            return;
        }

        const getActions = async () => {
            if (authTokens !== undefined) {
                try {
                    const url = `${config.get('apiPath')}/api/hardhead/${id}/actions`;
                    const response = await axios.get(url, {
                        headers: { 'X-Custom-Authorization': 'token ' + authTokens.token }
                    })
                    setData({ actions: response.data, isLoading: false, visible: true })
                }
                catch (e) {
                    console.error(e);
                    setData({ actions: [], isLoading: false, visible: false });
                }
            }
        }

        const loggedIn = authTokens ? true : false;

        if (!data.actions || lastLoggedIn !== loggedIn) {
            getActions();
            setLastLoggedIn(loggedIn);
        }
    }, [id, authTokens, initialActions])

    return (
        <ul className="actions">
            {data.visible ?
                data.actions.map(action =>
                    <li key={action.link.href}>
                        <a href={action.link.href} title={action.description} className="button large">{action.name}</a>
                    </li>) : null
            }
        </ul>
    )
}

export default HardheadActions;