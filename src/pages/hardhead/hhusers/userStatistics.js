import { useEffect, useState } from "react";
import config from "react-global-configuration";
import axios from "axios";
import { Post } from "../../../components";

const UserStatistics = ({ id }) => {
  const [userStatistics, setUserStatistics] = useState([]);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const getData = async () => {
      const url = `${config.get(
        "apiPath"
      )}/api/hardhead/statistics/users/${id}/summary`;
      try {
        setError(false);
        const response = await axios.get(url);
        if (!cancelled) {
          setUserStatistics(Array.isArray(response.data) ? response.data : []);
        }
      } catch (e) {
        console.error(e);
        if (!cancelled) {
          setUserStatistics([]);
          setError(true);
        }
      }
    };

    getData();
    return () => {
      cancelled = true;
    };
  }, [id]);

  const getPeriodTypeName = (period) => {
    switch (period) {
      case "All":
        return "frá upphafi";
      case "Last10":
        return "síðustu 10 ár";
      case "Last5":
        return "síðustu 5 ár";
      case "Last2":
        return "síðustu 2 ár";
      case "ThisYear":
        return "þetta ár";
      default:
        return "fleh";
    }
  };

  return (
    <div id="main">
      <Post
        title="Tölfræðin"
        // description="?"
        // dateFormatted="?"
        body={
          error ? (
            <p>Ekki tókst að sækja tölfræði.</p>
          ) : (
            <div className="table-wrapper">
              <table>
                <thead>
                  <tr>
                    <th>Tegund</th>
                    <th>Fjöldi</th>
                    <th>Fyrsta</th>
                  </tr>
                </thead>
                <tbody>
                  {userStatistics
                    ? userStatistics.map((stat) => (
                        <tr key={`${stat.typeName}-${stat.periodTypeName}`}>
                          <td>
                            {`${stat.typeName} ${getPeriodTypeName(
                              stat.periodTypeName
                            )}`}
                          </td>
                          <td>
                            {stat.list[0] ? stat.list[0].attendedCount : 0}
                          </td>
                          <td>
                            {stat.list[0]
                              ? stat.list[0].firstAttendedString
                              : null}
                          </td>
                        </tr>
                      ))
                    : null}
                </tbody>
              </table>
            </div>
          )
        }
      />
    </div>
  );
};

export default UserStatistics;
