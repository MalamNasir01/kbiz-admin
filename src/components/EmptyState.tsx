import styles from "./EmptyState.module.css";

export function EmptyState({ picture, children }: { picture: string; children: React.ReactNode }) {
  return (
    <div className={styles.empty}>
      <img src={picture} alt="" width={600} height={440} loading="lazy" />
      <p>{children}</p>
    </div>
  );
}
