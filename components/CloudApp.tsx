import { AppView, type AppProps } from '../App';
import { useCloudWorkspace } from '../hooks/useCloudWorkspace';

export default function CloudApp(props: AppProps) {
  const cloud = useCloudWorkspace();
  return <AppView {...props} data={cloud.data} cloud={cloud} />;
}
