import React, { Suspense } from 'react';
import { Spin } from 'antd';
import useHashchangeEvent from '@common/hooks/useHashchangeEvent';
import { componentMap } from '@modules/oh/SideBar/MenuItems';

const OhDataView = () => {
  const id = useHashchangeEvent() || 'hatchTable';
  const source = componentMap[id];

  return (
    <Suspense
      key={id}
      fallback={
        <div className="flex flex-1 items-center justify-center">
          <Spin />
        </div>
      }
    >
      {source}
    </Suspense>
  );
};

export default OhDataView;
