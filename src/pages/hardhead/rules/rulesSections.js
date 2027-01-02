import { useState, useEffect } from "react";
import config from "react-global-configuration";
import axios from "axios";

/**
 * Pass `initialRules` when the parent already loaded them from `/api/hardhead/rules`
 * to avoid one sub-rules request per chapter.
 * @param {{ id: number, initialRules?: any[] }} props
 */
const RulesSections = ({ id, initialRules }) => {
  const [data, setData] = useState({
    rules: initialRules ?? null,
    isLoading: false,
    visible: initialRules !== undefined,
  });

  useEffect(() => {
    if (initialRules !== undefined) {
      setData({ rules: initialRules, isLoading: false, visible: true });
      return;
    }

    const getAwards = async () => {
      const url = `${config.get("apiPath")}/api/hardhead/rules/${id}`;

      try {
        setData({ isLoading: true });
        const response = await axios.get(url);
        setData({ rules: response.data, isLoading: false, visible: true });
      } catch (e) {
        console.error(e);
        setData({ isLoading: false, visible: false });
      }
    };

    if (!data.rules) {
      getAwards();
    }
  }, [id, initialRules]);

  return (
    <ol>
      {data.visible
        ? data.rules.map((rule) => <li key={rule.id}>{rule.name}</li>)
        : null}
    </ol>
  );
};

export default RulesSections;
