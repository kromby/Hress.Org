import { useState, useEffect } from 'react';
import config from 'react-global-configuration';
import { MiniPost } from '../../../components';
import axios from 'axios';

const RulesSide = () => {
    const [data, setData] = useState({ rule: null, child: null, isLoading: false, visible: false })

    useEffect(() => {
        let id = 0;

        const getRule = async () => {
            try {
                const url = `${config.get('apiPath')}/api/hardhead/rules`;
                setData({ isLoading: true });
                const response = await axios.get(url);

                let min = 0;
                let max = response.data.length - 1;
                const random = Math.round(min + Math.random() * (max - min));

                const selectedRule = response.data[random];
                setData({ rule: selectedRule, isLoading: false, visible: true });

                let children = selectedRule.children;
                if (!children) {
                    id = selectedRule.id;
                    const childUrl = `${config.get('apiPath')}/api/hardhead/rules/${id}`;
                    const childResponse = await axios.get(childUrl);
                    children = childResponse.data;
                }

                if (children && children.length > 0) {
                    min = 0;
                    max = children.length - 1;
                    const childRandom = Math.round(min + Math.random() * (max - min));
                    setData({ rule: selectedRule, child: children[childRandom], isLoading: false, visible: true });
                }
            } catch (e) {
                console.error(e);
                setData({ isLoading: false, visible: false });
            }
        }

        // if (!data.rule) {
            getRule();
        // }
    }, [])

    return (
        <div>
            {data.visible ?
                <MiniPost
                    title="Lög og reglur"
                    href="/hardhead/rules"
                    description={
                        <span>
                            <u>{data.rule.name}</u>
                            <br />
                            {data.child ? data.child.name : null}
                        </span>
                    }
                />
                : null}
        </div>
    )
}

export default RulesSide;