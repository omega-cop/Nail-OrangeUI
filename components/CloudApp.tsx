import { AppView, type AppProps } from '../App';
import { useCloudWorkspace } from '../hooks/useCloudWorkspace';

export default function CloudApp(props: AppProps) {
  const cloud = useCloudWorkspace(props.uid, Boolean(props.sessionLocked));
  return <AppView {...props} data={cloud.data} cloud={cloud} />;
}
